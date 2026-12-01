-- Special Leave preserves scheduled weekends; range copies preserve every visible team's Lead choices.
begin;
update public.shift_statuses set color='#7edc98' where id='special_marriage';
alter table public.special_leave_request_days add column excluded_weekend boolean not null default false;
create or replace function public.special_leave_dates(p_profile uuid,p_start date,p_end date)
returns table(shift_date date) language plpgsql stable security definer set search_path=public as $$
begin
  if p_start is null or p_end is null or p_end<p_start then raise exception 'Choose a valid start and end date.';end if;
  if exists(select 1 from public.schedule_overrides o join public.shift_statuses s on s.id=o.status_id
      where o.profile_id=p_profile and o.shift_date between p_start and p_end and (s.kind='leave' or o.status_id='low_day'))
    or exists(select 1 from public.low_day_credits c where c.profile_id=p_profile and c.worked_date between p_start and p_end and c.holiday_batch_id is null)
    then raise exception 'This range overlaps leave, a replacement day or confirmed work. Choose a different range.';end if;
  return query select d.day::date from generate_series(p_start::timestamp,p_end::timestamp,interval '1 day') d(day)
    left join public.schedule_overrides o on o.profile_id=p_profile and o.shift_date=d.day::date
    where coalesce(o.status_id,public.rotation_status_on(p_profile,d.day::date)) is distinct from 'weekend';
  if not found then raise exception 'This range has no eligible days. Scheduled weekends stay unchanged.';end if;
end $$;

-- Restore only linked, active approved days whose recorded previous state was Weekend.
-- Keep the original request-day snapshot as excluded history so cancellation cannot restore it twice.
do $$ declare request public.special_leave_requests; day public.special_leave_request_days; saved public.schedule_overrides;
  removed date[]; previous_context text:=current_setting('app.special_leave_mutation',true);
begin
  perform set_config('app.special_leave_mutation','on',true);
  for request in select * from public.special_leave_requests where status='approved' order by id for update loop
    removed:='{}';
    for day in select * from public.special_leave_request_days where request_id=request.id and active
      and coalesce(prior_override->>'status_id',public.rotation_status_on(profile_id,shift_date))='weekend' order by shift_date for update loop
      select * into saved from public.schedule_overrides where id=day.override_id for update;
      if saved.id is null or saved.profile_id<>request.profile_id or saved.shift_date<>day.shift_date
        or saved.status_id<>request.status_id or saved.note is distinct from 'Special leave request '||request.id::text
        then raise exception 'A Special Leave weekend changed. Review request % before applying this migration.',request.id;end if;
      if day.prior_override is null then delete from public.schedule_overrides where id=saved.id;
      else update public.schedule_overrides set status_id=day.prior_override->>'status_id',note=day.prior_override->>'note',
        holiday_override_batch_id=(day.prior_override->>'holiday_override_batch_id')::uuid,updated_at=now() where id=saved.id;end if;
      update public.special_leave_request_days set active=false,excluded_weekend=true where request_id=day.request_id and shift_date=day.shift_date;
      removed:=array_append(removed,day.shift_date);
    end loop;
    if cardinality(removed)>0 then
      update public.special_leave_requests set charged_days=greatest(0,charged_days-cardinality(removed)) where id=request.id;
      insert into public.audit_log(actor_id,action,entity_type,entity_id,detail) values(null,'special_leave.weekends_excluded','special_leave_request',request.id::text,
        jsonb_build_object('profile_id',request.profile_id,'dates',removed));
    end if;
  end loop;
  perform set_config('app.special_leave_mutation',coalesce(previous_context,''),true);
end $$;
create or replace function public.get_special_leave()
returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if auth.uid() is null or public.is_claimed_user() is not true then raise exception 'Profile access required.' using errcode='42501'; end if;
  return jsonb_build_object('enabled',true,'catalogVersion',2,'skipWeekends',true,
    'types',(select jsonb_agg(jsonb_build_object('id',t.id,'label',t.label,'statusId',t.status_id,'color',s.color,'active',t.active)
      order by t.created_at,t.id) from public.special_leave_types t join public.shift_statuses s on s.id=t.status_id),
    -- Read-only compatibility fields for the short migration-before-client-deploy interval.
    'policies','[]'::jsonb,
    'occasions',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'profileId',o.profile_id,'typeId',o.type_id,
      'occasionDate',o.occasion_date,'country',o.country,'allowanceDays',o.allowance_days,'countingMethod',o.counting_method,
      'usedDays',(select coalesce(sum(r.charged_days),0) from public.special_leave_requests r where r.occasion_id=o.id and r.status='approved')))
      from public.special_leave_occasions o where public.special_leave_can_request(o.profile_id)),'[]'::jsonb),
    'requests',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'profileId',r.profile_id,'occasionId',r.occasion_id,
      'typeId',r.type_id,'typeLabel',r.type_label,'statusId',r.status_id,'startDate',r.start_date,'endDate',r.end_date,
      'note',r.note,'status',r.status,'requestedDays',r.requested_days,'chargedDays',r.charged_days,
      'requestedAt',r.requested_at,'decidedAt',r.decided_at,
      'chargedDates',coalesce((select jsonb_agg(d.shift_date order by d.shift_date) from public.special_leave_request_days d where d.request_id=r.id and not d.excluded_weekend),'[]'::jsonb))
      order by r.requested_at desc,r.id) from public.special_leave_requests r where public.special_leave_can_request(r.profile_id)),'[]'::jsonb));
end $$;

create table public.rotation_range_lead_teams (
  range_id uuid not null references public.rotation_ranges(id) on delete cascade,
  department_id uuid not null references public.departments(id) on delete cascade,
  lead_days boolean[] not null check(cardinality(lead_days)=7),
  primary key(range_id,department_id)
);
alter table public.rotation_range_lead_teams enable row level security;
revoke all on public.rotation_range_lead_teams from public,anon,authenticated;
create or replace function public.rotation_range_rows(p_profiles uuid[])
returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'revision',r.revision,'profileId',r.profile_id,
    'departmentId',case when public.current_user_can_access_department(r.department_id) then r.department_id end,
    'effectiveStart',r.effective_start,'effectiveEnd',r.effective_end,'pattern',r.pattern,
    'leadDays',case when cardinality(targets.ids)>0 then to_jsonb(r.lead_days) else 'null'::jsonb end,
    'leadDepartmentIds',targets.ids,'leadDaysByDepartment',coalesce((select jsonb_object_agg(team,mask) from (
      select team,r.lead_days mask from unnest(targets.ids) team where r.lead_days is not null and team=any(public.rotation_lead_team_ids(r.profile_id,r.department_id))
      union all select x.department_id,x.lead_days from public.rotation_range_lead_teams x where x.range_id=r.id and x.department_id=any(targets.ids)
    ) choices),'{}'::jsonb)) order by r.revision),'[]'::jsonb)
  from public.rotation_ranges r cross join lateral(select array(select team from (
    select unnest(public.rotation_lead_team_ids(r.profile_id,r.department_id)) team
    union select x.department_id from public.rotation_range_lead_teams x where x.range_id=r.id and x.department_id=any(public.profile_team_ids(r.profile_id))
  ) eligible where public.current_user_can_access_department(team) order by team) ids) targets
  where r.profile_id=any(p_profiles) and public.current_user_can_read_profile(r.profile_id);
$$;
create or replace function public.get_rotation_ranges()
returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if auth.uid() is null or public.is_claimed_user() is not true then raise exception 'Profile access required.' using errcode='42501';end if;
  return jsonb_build_object('enabled',true,'teamScopes',true,'copyLeadTeams',true,
    'ranges',public.rotation_range_rows(array(select id from public.employee_profiles where public.current_user_can_read_profile(id))),
    'inheritedLeads',public.inherited_rotation_leads());
end $$;

alter function public.save_scoped_rotation_drafts(uuid,jsonb) rename to save_scoped_rotation_drafts_before_copy;
revoke all on function public.save_scoped_rotation_drafts_before_copy(uuid,jsonb) from public,anon,authenticated;
create function public.save_scoped_rotation_drafts(p_department_id uuid,p_changes jsonb)
returns jsonb language plpgsql security definer set search_path=public as $$
declare e jsonb; choice record; target uuid; eligible uuid[]; copy_plan jsonb:='[]'; base_changes jsonb:='[]';
  day_mask boolean[]; shifts text[]; first_date date; last_date date; saved_range uuid; result jsonb;
begin
  if auth.uid() is null or public.is_claimed_user() is not true or public.current_role() is null or public.current_role() not in('admin','lead')
    or public.current_user_can_manage_department(p_department_id) is not true then raise exception 'Department access denied.' using errcode='42501';end if;
  if jsonb_typeof(p_changes) is distinct from 'array' or jsonb_array_length(p_changes)=0 then raise exception 'Choose rotation changes to save.';end if;
  if (select count(*)<>count(distinct row->>'profileId') from jsonb_array_elements(p_changes) row) then raise exception 'Each changed person must appear once.';end if;
  -- Acquire all visible eligible team locks before any profile lock or inner save.
  perform 1 from public.departments d where d.id=p_department_id or exists(select 1 from jsonb_array_elements(p_changes) row
    where d.id=any(public.rotation_lead_team_ids((row->>'profileId')::uuid,p_department_id)))
    or(public.current_role()='admin' and exists(select 1 from jsonb_array_elements(p_changes) row where row->>'action'='reset')) order by d.id for update;
  perform 1 from public.employee_profiles p where p.id in(select (row->>'profileId')::uuid from jsonb_array_elements(p_changes) row) order by p.id for update;
  if public.current_user_can_manage_department(p_department_id) is not true then raise exception 'Department access changed.' using errcode='42501';end if;
  for e in select value from jsonb_array_elements(p_changes) loop
    if coalesce(e->>'action','save') not in('save','move','reset') then raise exception 'Unknown rotation change.';end if;
    eligible:=public.rotation_lead_team_ids((e->>'profileId')::uuid,p_department_id);
    target:=coalesce(nullif(e->>'leadDepartmentId','')::uuid,case when cardinality(eligible)=1 then eligible[1] end);
    if target is null or not target=any(eligible) or public.current_user_can_manage_department(target) is not true then
      raise exception 'Choose an assigned Lead team inside the selected department.' using errcode='42501';end if;
    if e ? 'alsoLeadDaysByDepartment' then
      if e->>'action' in('move','reset') or jsonb_typeof(e->'alsoLeadDaysByDepartment') is distinct from 'object'
        or not e ? 'alsoRange' or not exists(select 1 from jsonb_object_keys(e->'alsoLeadDaysByDepartment')) then raise exception 'Choose valid range copies.';end if;
      if not e ? 'expectedRanges' or e->'expectedRanges' is distinct from public.rotation_range_rows(array[(e->>'profileId')::uuid]) then
        raise exception 'Saved rotation ranges changed. Reload and review before saving.';end if;
      first_date:=(e->'alsoRange'->>'start')::date;last_date:=(e->'alsoRange'->>'end')::date;
      if first_date is null or last_date is null or last_date<first_date then raise exception 'Choose a valid rotation range.';end if;
      if public.current_role()='lead' and first_date<(now() at time zone 'Africa/Cairo')::date then raise exception 'Department Leads cannot change past rotation ranges.';end if;
      if jsonb_typeof(e->'pattern') is distinct from 'array' or jsonb_array_length(e->'pattern')<>7
        or exists(select 1 from jsonb_array_elements_text(e->'pattern') s where s is null or s not in('morning','midday','night','weekend')) then raise exception 'Choose seven rotational weekday shifts.';end if;
      for choice in select * from jsonb_each(e->'alsoLeadDaysByDepartment') loop
        if not choice.key::uuid=any(eligible) or public.current_user_can_manage_department(choice.key::uuid) is not true then raise exception 'Copied Lead team is outside your scope.' using errcode='42501';end if;
        if jsonb_typeof(choice.value) is distinct from 'array' or jsonb_array_length(choice.value)<>7
          or exists(select 1 from jsonb_array_elements(choice.value) b where jsonb_typeof(b)<>'boolean')
          or exists(select 1 from generate_series(0,6) day where choice.value->day='true'::jsonb and e->'pattern'->>day='weekend') then raise exception 'Choose seven valid weekday Lead choices.';end if;
        copy_plan:=copy_plan||jsonb_build_array(jsonb_build_object('profile',e->>'profileId','team',choice.key,'start',first_date,'end',last_date,'mask',choice.value));
      end loop;
      if not e->'alsoLeadDaysByDepartment' ? target::text then raise exception 'The primary Lead team is missing from the copy.';end if;
      if coalesce((e->>'applyPrimary')::boolean,true) then base_changes:=base_changes||jsonb_build_array(e-'alsoRange'-'alsoLeadDaysByDepartment');end if;
    else base_changes:=base_changes||jsonb_build_array(e);end if;
    if coalesce((e->>'applyPrimary')::boolean,true) and coalesce(e->>'effectiveEnd','')<>'' and coalesce((e->>'preserveLeads')::boolean,false)=false then
      copy_plan:=copy_plan||jsonb_build_array(jsonb_build_object('profile',e->>'profileId','team',target,'start',e->>'effectiveStart','end',e->>'effectiveEnd','mask',e->'leadDays'));
    end if;
  end loop;
  if exists(select 1 from jsonb_array_elements(copy_plan) a,jsonb_array_elements(copy_plan) b where a->>'profile'<b->>'profile' and a->>'team'=b->>'team'
    and exists(select 1 from generate_series(greatest((a->>'start')::date,(b->>'start')::date)::timestamp,least((a->>'end')::date,(b->>'end')::date)::timestamp,interval '1 day') d
      where a->'mask'->(extract(isodow from d)::integer-1)='true'::jsonb and b->'mask'->(extract(isodow from d)::integer-1)='true'::jsonb)) then raise exception 'Only one person can be Lead for a weekday in overlapping copied ranges.';end if;
  if jsonb_array_length(base_changes)>0 then result:=public.save_scoped_rotation_drafts_before_copy(p_department_id,base_changes);
  else result:=jsonb_build_object('rotations','[]'::jsonb,'lead_rotations','[]'::jsonb,'lead_department_ids','[]'::jsonb,'removed_rotation_ids','[]'::jsonb,'reset_profile_ids','[]'::jsonb);end if;
  for e in select value from jsonb_array_elements(p_changes) where value ? 'alsoLeadDaysByDepartment' loop
    eligible:=public.rotation_lead_team_ids((e->>'profileId')::uuid,p_department_id);
    target:=coalesce(nullif(e->>'leadDepartmentId','')::uuid,eligible[1]);
    select array_agg(s order by n) into shifts from jsonb_array_elements_text(e->'pattern') with ordinality x(s,n);
    select array_agg(s::boolean order by n) into day_mask from jsonb_array_elements_text(e->'alsoLeadDaysByDepartment'->(target::text)) with ordinality x(s,n);
    insert into public.rotation_ranges(profile_id,department_id,effective_start,effective_end,pattern,lead_days,created_by)
      values((e->>'profileId')::uuid,target,(e->'alsoRange'->>'start')::date,(e->'alsoRange'->>'end')::date,shifts,day_mask,auth.uid()) returning id into saved_range;
    for choice in select * from jsonb_each(e->'alsoLeadDaysByDepartment') where key<>target::text loop
      select array_agg(s::boolean order by n) into day_mask from jsonb_array_elements_text(choice.value) with ordinality x(s,n);
      insert into public.rotation_range_lead_teams(range_id,department_id,lead_days) values(saved_range,choice.key::uuid,day_mask);
    end loop;
    insert into public.audit_log(actor_id,action,entity_type,entity_id,detail) values(auth.uid(),'rotation.range_copied','profile',e->>'profileId',jsonb_build_object('range_id',saved_range,'from',e->'alsoRange'->>'start','through',e->'alsoRange'->>'end'));
  end loop;
  return result||jsonb_build_object('rangeState',public.get_rotation_ranges());
end $$;
revoke all on function public.save_scoped_rotation_drafts(uuid,jsonb) from public,anon,authenticated;
grant execute on function public.save_scoped_rotation_drafts(uuid,jsonb) to authenticated;
select pg_notify('pgrst','reload schema');
commit;
