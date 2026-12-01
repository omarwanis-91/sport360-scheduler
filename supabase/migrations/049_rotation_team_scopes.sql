-- Route combined-view edits to real teams and resolve previously saved container Lead history.
begin;
create function public.rotation_lead_team_ids(p_profile uuid,p_scope uuid)
returns uuid[] language sql stable security definer set search_path=public as $$
  with recursive scope as (select id from public.departments where id=p_scope union all
    select child.id from public.departments child join scope parent on child.parent_department_id=parent.id)
  select coalesce(array_agg(d.id order by d.id),'{}'::uuid[]) from public.departments d
    where d.id=any(public.profile_team_ids(p_profile)) and d.id in(select id from scope)
      and not d.is_container and not exists(select 1 from public.departments child where child.parent_department_id=d.id);
$$;
create or replace function public.rotation_range_rows(p_profiles uuid[])
returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'revision',r.revision,'profileId',r.profile_id,
    'departmentId',case when public.current_user_can_access_department(r.department_id) then r.department_id end,
    'effectiveStart',r.effective_start,'effectiveEnd',r.effective_end,'pattern',r.pattern,
    'leadDays',case when cardinality(targets.ids)>0 then to_jsonb(r.lead_days) else 'null'::jsonb end,
    'leadDepartmentIds',to_jsonb(targets.ids)) order by r.revision),'[]'::jsonb)
  from public.rotation_ranges r cross join lateral(select array(select team from unnest(public.rotation_lead_team_ids(r.profile_id,r.department_id)) team
    where public.current_user_can_access_department(team) order by team) ids) targets
  where r.profile_id=any(p_profiles) and public.current_user_can_read_profile(r.profile_id);
$$;
create function public.inherited_rotation_leads()
returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id','inherited:'||l.id::text||':'||team.id::text,
    'sourceKey',md5(l.department_id::text),'departmentId',team.id,'effectiveStart',l.effective_start,
    'pattern',(select jsonb_agg(case when slot.person<>'' and public.current_user_can_read_profile(slot.person::uuid)
      and team.id=any(public.rotation_lead_team_ids(slot.person::uuid,l.department_id)) then slot.person else '' end order by slot.day)
      from jsonb_array_elements_text(l.pattern) with ordinality slot(person,day))) order by l.effective_start,l.id,team.id),'[]'::jsonb)
  from public.department_lead_rotation_versions l join public.departments parent on parent.id=l.department_id
  cross join public.departments team
  where (parent.is_container or exists(select 1 from public.departments child where child.parent_department_id=parent.id))
    and not team.is_container and not exists(select 1 from public.departments child where child.parent_department_id=team.id)
    and public.current_user_can_access_department(team.id)
    and exists(with recursive scope as(select id from public.departments where parent_department_id=parent.id union all
      select child.id from public.departments child join scope ancestor on child.parent_department_id=ancestor.id) select 1 from scope where id=team.id);
$$;
create or replace function public.get_rotation_ranges()
returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if auth.uid() is null or public.is_claimed_user() is not true then raise exception 'Profile access required.' using errcode='42501';end if;
  return jsonb_build_object('enabled',true,'teamScopes',true,'ranges',public.rotation_range_rows(array(select id from public.employee_profiles where public.current_user_can_read_profile(id))),
    'inheritedLeads',public.inherited_rotation_leads());
end $$;
alter function public.get_schedule_analytics(integer,uuid,boolean) rename to get_schedule_analytics_before_team_scopes;
revoke all on function public.get_schedule_analytics_before_team_scopes(integer,uuid,boolean) from public,anon,authenticated;
create function public.get_schedule_analytics(p_year integer,p_department_id uuid default null,p_direct_only boolean default false)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare snapshot jsonb:=public.get_schedule_analytics_before_team_scopes(p_year,p_department_id,p_direct_only);
begin
  return snapshot||jsonb_build_object('rotationRanges',coalesce(snapshot->'rotationRanges','[]'::jsonb),
    'inheritedLeadRotations',coalesce((select jsonb_agg(row) from jsonb_array_elements(public.inherited_rotation_leads()) row
    where (row->>'effectiveStart')::date<=make_date(p_year,12,31) and exists(select 1 from jsonb_array_elements(snapshot->'departments') d where d->>'id'=row->>'departmentId')),'[]'::jsonb));
end $$;

create function public.save_scoped_rotation_drafts(p_department_id uuid,p_changes jsonb)
returns jsonb language plpgsql security definer set search_path=public as $$
declare entry jsonb; routed jsonb:='[]'; target uuid; choices uuid[]; team uuid; chunk jsonb; saved jsonb;
  result jsonb:=jsonb_build_object('rotations','[]'::jsonb,'removed_rotation_ids','[]'::jsonb,'reset_profile_ids','[]'::jsonb);
begin
  if auth.uid() is null or public.is_claimed_user() is not true or public.current_role() is null or public.current_role() not in('admin','lead')
    or public.current_user_can_manage_department(p_department_id) is not true then raise exception 'Department access denied.' using errcode='42501';end if;
  if jsonb_typeof(p_changes) is distinct from 'array' or jsonb_array_length(p_changes)=0 then raise exception 'Choose rotation changes to save.';end if;
  if (select count(*)<>count(distinct row->>'profileId') from jsonb_array_elements(p_changes) row) then raise exception 'Each changed person must appear once.';end if;
  for entry in select value from jsonb_array_elements(p_changes) loop
    choices:=public.rotation_lead_team_ids((entry->>'profileId')::uuid,p_department_id);
    target:=coalesce(nullif(entry->>'leadDepartmentId','')::uuid,case when cardinality(choices)=1 then choices[1] end);
    if target is null or not target=any(choices) or public.current_user_can_manage_department(target) is not true then
      raise exception 'Choose an assigned Lead team inside the selected department.' using errcode='42501';end if;
    routed:=routed||jsonb_build_array(entry||jsonb_build_object('leadDepartmentId',target));
  end loop;
  -- Lock every relevant department first, then all changed profiles. Inner saves reuse these locks.
  perform 1 from public.departments d where d.id=p_department_id or d.id in(select (row->>'leadDepartmentId')::uuid from jsonb_array_elements(routed) row)
    or (public.current_role()='admin' and exists(select 1 from jsonb_array_elements(routed) row where row->>'action'='reset')) order by d.id for update;
  perform 1 from public.employee_profiles p where p.id in(select (row->>'profileId')::uuid from jsonb_array_elements(routed) row) order by p.id for update;
  if public.current_user_can_manage_department(p_department_id) is not true then raise exception 'Department access changed.' using errcode='42501';end if;
  for entry in select value from jsonb_array_elements(routed) loop
    if not (entry->>'leadDepartmentId')::uuid=any(public.rotation_lead_team_ids((entry->>'profileId')::uuid,p_department_id)) then raise exception 'Team membership changed.' using errcode='42501';end if;
  end loop;
  for team in select distinct (row->>'leadDepartmentId')::uuid from jsonb_array_elements(routed) row order by 1 loop
    select jsonb_agg(row) into chunk from jsonb_array_elements(routed) row where (row->>'leadDepartmentId')::uuid=team;
    saved:=public.save_bounded_rotation_drafts(team,chunk);
    result:=jsonb_build_object('rotations',(result->'rotations')||(saved->'rotations'),
      'removed_rotation_ids',(result->'removed_rotation_ids')||(saved->'removed_rotation_ids'),'reset_profile_ids',(result->'reset_profile_ids')||(saved->'reset_profile_ids'));
  end loop;
  return result||jsonb_build_object('rangeState',public.get_rotation_ranges(),
    'lead_department_ids',(select jsonb_agg(distinct row->>'leadDepartmentId') from jsonb_array_elements(routed) row),
    'lead_rotations',coalesce((select jsonb_agg(to_jsonb(l)) from public.department_lead_rotation_versions l where public.current_user_can_access_department(l.department_id)),'[]'::jsonb));
end $$;
revoke all on function public.rotation_lead_team_ids(uuid,uuid),public.inherited_rotation_leads(),public.save_scoped_rotation_drafts(uuid,jsonb),
  public.get_schedule_analytics(integer,uuid,boolean) from public,anon,authenticated;
grant execute on function public.save_scoped_rotation_drafts(uuid,jsonb),public.get_schedule_analytics(integer,uuid,boolean) to authenticated;
select pg_notify('pgrst','reload schema');
commit;
