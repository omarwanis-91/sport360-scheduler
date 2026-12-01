-- Inclusive, temporary rotation applications. Existing ongoing versions are never rewritten by a range.
begin;
create table public.rotation_ranges (
  id uuid primary key default gen_random_uuid(),
  revision bigint generated always as identity unique,
  profile_id uuid not null references public.employee_profiles(id) on delete cascade,
  department_id uuid not null references public.departments(id) on delete cascade,
  effective_start date not null,
  effective_end date not null check(effective_end>=effective_start),
  pattern text[] not null check(cardinality(pattern)=7 and pattern <@ array['morning','midday','night','weekend']::text[]),
  lead_days boolean[] check(lead_days is null or cardinality(lead_days)=7),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);
create index rotation_ranges_by_profile on public.rotation_ranges(profile_id,effective_start,effective_end);
alter table public.rotation_ranges enable row level security;
revoke all on public.rotation_ranges from public,anon,authenticated;

create function public.rotation_range_rows(p_profiles uuid[])
returns jsonb language sql stable security definer set search_path=public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'revision',r.revision,'profileId',r.profile_id,
    'departmentId',case when public.current_user_can_access_department(r.department_id) then r.department_id end,
    'effectiveStart',r.effective_start,'effectiveEnd',r.effective_end,'pattern',r.pattern,
    'leadDays',case when public.current_user_can_access_department(r.department_id) then to_jsonb(r.lead_days) else 'null'::jsonb end)
    order by r.revision),'[]'::jsonb) from public.rotation_ranges r
    where r.profile_id=any(p_profiles) and public.current_user_can_read_profile(r.profile_id);
$$;
create function public.get_rotation_ranges()
returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if auth.uid() is null or public.is_claimed_user() is not true then raise exception 'Profile access required.' using errcode='42501'; end if;
  return jsonb_build_object('enabled',true,'ranges',public.rotation_range_rows(array(select id from public.employee_profiles where public.current_user_can_read_profile(id))));
end $$;

create or replace function public.rotation_status_on(p_profile uuid,p_date date)
returns text language sql stable security definer set search_path=public as $$
  select coalesce((select r.pattern[extract(isodow from p_date)::integer] from public.rotation_ranges r
    where r.profile_id=p_profile and p_date between r.effective_start and r.effective_end order by revision desc limit 1),
    (select case when array_length(r.pattern,1)=7 then r.pattern[extract(isodow from p_date)::integer]
      else r.pattern[((p_date-r.effective_start)%array_length(r.pattern,1))+1] end
    from public.rotation_versions r where r.profile_id=p_profile and r.effective_start<=p_date order by r.effective_start desc limit 1));
$$;

-- Existing authorization and field redaction stay in the protected analytics snapshot.
alter function public.get_schedule_analytics(integer,uuid,boolean) rename to get_schedule_analytics_before_ranges;
revoke all on function public.get_schedule_analytics_before_ranges(integer,uuid,boolean) from public,anon,authenticated;
create function public.get_schedule_analytics(p_year integer,p_department_id uuid default null,p_direct_only boolean default false)
returns jsonb language plpgsql stable security definer set search_path=public as $$
declare snapshot jsonb:=public.get_schedule_analytics_before_ranges(p_year,p_department_id,p_direct_only);
begin
  return snapshot||jsonb_build_object('rotationRanges',coalesce((select jsonb_agg(r) from jsonb_array_elements(public.rotation_range_rows(array(
    select (p->>'id')::uuid from jsonb_array_elements(snapshot->'profiles') p))) r
    where (r->>'effectiveStart')::date<=make_date(p_year,12,31) and (r->>'effectiveEnd')::date>=make_date(p_year,1,1)),'[]'::jsonb));
end $$;

alter function public.reset_person_rotation(uuid) rename to reset_person_rotation_before_ranges;
revoke all on function public.reset_person_rotation_before_ranges(uuid) from public,anon,authenticated;
create function public.reset_person_rotation(p_profile_id uuid)
returns jsonb language plpgsql security definer set search_path=public as $$
declare result jsonb;
begin
  result:=public.reset_person_rotation_before_ranges(p_profile_id);
  delete from public.rotation_ranges where profile_id=p_profile_id;
  return result;
end $$;

create function public.save_bounded_rotation_drafts(p_department_id uuid,p_changes jsonb)
returns jsonb language plpgsql security definer set search_path=public as $$
declare e jsonb; period jsonb; periods jsonb:='[]'; base_changes jsonb:='[]'; result jsonb;
  target uuid; first_date date; last_date date; shifts text[]; leads boolean[]; source public.rotation_ranges;
begin
  if auth.uid() is null or public.is_claimed_user() is not true or public.current_role() is null or public.current_role() not in ('admin','lead')
    or public.current_user_can_manage_department(p_department_id) is not true then raise exception 'Not allowed to save department rotations.' using errcode='42501'; end if;
  if jsonb_typeof(p_changes) is distinct from 'array' or jsonb_array_length(p_changes)=0 then raise exception 'Choose rotation changes to save.'; end if;
  if (select count(*)<>count(distinct r->>'profileId') from jsonb_array_elements(p_changes) r) then raise exception 'Each changed person must appear once.'; end if;
  -- Match the legacy batch lock order, including departments a full reset can affect.
  perform 1 from public.departments d where d.id=p_department_id or (public.current_role()='admin' and exists(
    select 1 from jsonb_array_elements(p_changes) r where r->>'action'='reset' and (
      public.profile_belongs_to_department((r->>'profileId')::uuid,d.id)
      or exists(select 1 from public.department_lead_rotation_versions l where l.department_id=d.id and l.pattern ? (r->>'profileId'))
      or exists(select 1 from public.rotation_ranges x where x.department_id=d.id and x.profile_id=(r->>'profileId')::uuid)))) order by d.id for update;
  perform 1 from public.employee_profiles p where p.id in(select (r->>'profileId')::uuid from jsonb_array_elements(p_changes) r) order by p.id for update;
  if public.is_claimed_user() is not true or public.current_role() is null or public.current_role() not in ('admin','lead') or public.current_user_can_manage_department(p_department_id) is not true then raise exception 'Department access changed. Reload before saving.' using errcode='42501';end if;
  for e in select value from jsonb_array_elements(p_changes) loop
    target:=(e->>'profileId')::uuid;
    if public.profile_belongs_to_department(target,p_department_id) is not true
      or (public.current_role()='lead' and public.profile_directly_belongs_to_department(target,p_department_id) is not true)
      then raise exception 'Changed person is outside your department.' using errcode='42501'; end if;
    if coalesce(e->>'action','save') not in ('save','move','reset') then raise exception 'Unknown rotation change.'; end if;
    if e->>'action'='reset' then base_changes:=base_changes||jsonb_build_array(e);continue; end if;
    if coalesce((e->>'applyPrimary')::boolean,true) and public.current_role()='lead' and (e->>'effectiveStart')::date<(now() at time zone 'Africa/Cairo')::date then raise exception 'Department Leads cannot change past rotation versions.';end if;
    if e ? 'sourceRangeId' and coalesce(e->>'effectiveEnd','')='' then raise exception 'A saved range requires an effective end.'; end if;
    if coalesce(e->>'effectiveEnd','')<>'' or e ? 'alsoRange' or e ? 'sourceRangeId' then
      if e->>'action'='move' then raise exception 'Use a regular rotation edit to apply a date range.'; end if;
      if not e ? 'expectedRanges' or e->'expectedRanges' is distinct from public.rotation_range_rows(array[target]) then
        raise exception 'Saved rotation ranges changed. Reload and review before saving.'; end if;
    end if;
    if coalesce(e->>'effectiveEnd','')<>'' and coalesce((e->>'applyPrimary')::boolean,true) then
      periods:=periods||jsonb_build_array(e||jsonb_build_object('start',e->>'effectiveStart','end',e->>'effectiveEnd'));
    elsif coalesce((e->>'applyPrimary')::boolean,true) then base_changes:=base_changes||jsonb_build_array(e); end if;
    if e ? 'alsoRange' then periods:=periods||jsonb_build_array((e-'sourceRangeId')||jsonb_build_object('start',e->'alsoRange'->>'start','end',e->'alsoRange'->>'end')); end if;
    if coalesce((e->>'applyPrimary')::boolean,true)=false and not e ? 'alsoRange' then raise exception 'Choose a range to apply.'; end if;
  end loop;
  -- Validate all ranges before the base transaction or any range writes.
  for period in select value from jsonb_array_elements(periods) loop
    first_date:=(period->>'start')::date;last_date:=(period->>'end')::date;
    if first_date is null or last_date is null or last_date<first_date then raise exception 'Choose a valid rotation range.'; end if;
    if public.current_role()='lead' and first_date<(now() at time zone 'Africa/Cairo')::date then raise exception 'Department Leads cannot change past rotation ranges.'; end if;
    if jsonb_typeof(period->'pattern') is distinct from 'array' or jsonb_array_length(period->'pattern')<>7
      or exists(select 1 from jsonb_array_elements_text(period->'pattern') s where s is null or s not in ('morning','midday','night','weekend'))
      then raise exception 'Choose seven rotational weekday shifts.'; end if;
    if not coalesce((period->>'preserveLeads')::boolean,false) and (
      jsonb_typeof(period->'leadDays') is distinct from 'array' or jsonb_array_length(period->'leadDays')<>7
      or exists(select 1 from jsonb_array_elements(period->'leadDays') b where jsonb_typeof(b)<>'boolean')
      or exists(select 1 from generate_series(0,6) day where period->'leadDays'->day='true'::jsonb and period->'pattern'->>day='weekend'))
      then raise exception 'Choose seven valid weekday Lead choices.'; end if;
    if period ? 'sourceRangeId' then
      select * into source from public.rotation_ranges where id=(period->>'sourceRangeId')::uuid for update;
      if not found or source.profile_id<>(period->>'profileId')::uuid or source.department_id<>p_department_id then raise exception 'Saved range access denied.' using errcode='42501'; end if;
      if public.current_role()='lead' and source.effective_start<(now() at time zone 'Africa/Cairo')::date then raise exception 'Only Admin can edit a historical range.'; end if;
    end if;
  end loop;
  if exists(select 1 from jsonb_array_elements(periods) a,jsonb_array_elements(periods) b where a->>'profileId'<b->>'profileId'
    and coalesce((a->>'preserveLeads')::boolean,false)=false and coalesce((b->>'preserveLeads')::boolean,false)=false and exists(
      select 1 from generate_series(greatest((a->>'start')::date,(b->>'start')::date)::timestamp,least((a->>'end')::date,(b->>'end')::date)::timestamp,interval '1 day') d
      where a->'leadDays'->(extract(isodow from d)::integer-1)='true'::jsonb and b->'leadDays'->(extract(isodow from d)::integer-1)='true'::jsonb))
    then raise exception 'Only one person can be Lead for a weekday in overlapping ranges.'; end if;
  if jsonb_array_length(base_changes)>0 then result:=public.save_reviewed_rotation_drafts(p_department_id,base_changes);
  else result:=jsonb_build_object('rotations','[]'::jsonb,'removed_rotation_ids','[]'::jsonb,'reset_profile_ids','[]'::jsonb,
    'lead_rotations',coalesce((select jsonb_agg(to_jsonb(l)) from public.department_lead_rotation_versions l where department_id=p_department_id),'[]'::jsonb));end if;
  for period in select value from jsonb_array_elements(periods) loop
    select array_agg(s order by n) into shifts from jsonb_array_elements_text(period->'pattern') with ordinality x(s,n);
    leads:=null;
    if not coalesce((period->>'preserveLeads')::boolean,false) then select array_agg(s::boolean order by n) into leads from jsonb_array_elements_text(period->'leadDays') with ordinality x(s,n);end if;
    if period ? 'sourceRangeId' then
      update public.rotation_ranges set effective_start=(period->>'start')::date,effective_end=(period->>'end')::date,
        pattern=shifts,lead_days=leads,revision=default where id=(period->>'sourceRangeId')::uuid returning * into source;
    else insert into public.rotation_ranges(profile_id,department_id,effective_start,effective_end,pattern,lead_days,created_by)
      values((period->>'profileId')::uuid,p_department_id,(period->>'start')::date,(period->>'end')::date,shifts,leads,auth.uid()) returning * into source;end if;
    insert into public.audit_log(actor_id,action,entity_type,entity_id,detail) values(auth.uid(),'rotation.range_saved','profile',source.profile_id::text,
      jsonb_build_object('range_id',source.id,'from',source.effective_start,'through',source.effective_end));
  end loop;
  return result||jsonb_build_object('rangeState',public.get_rotation_ranges());
end $$;

create function public.remove_rotation_range(p_id uuid,p_revision bigint)
returns jsonb language plpgsql security definer set search_path=public as $$
declare r public.rotation_ranges;
begin
  select * into r from public.rotation_ranges where id=p_id;
  if auth.uid() is null or public.is_claimed_user() is not true or not found or public.current_role() is null or public.current_role() not in ('admin','lead')
    or public.current_user_can_manage_department(r.department_id) is not true
    or (public.current_role()='lead' and public.profile_directly_belongs_to_department(r.profile_id,r.department_id) is not true)
    then raise exception 'Range access denied.' using errcode='42501'; end if;
  perform 1 from public.departments where id=r.department_id for update;
  perform 1 from public.employee_profiles where id=r.profile_id for update;
  select * into r from public.rotation_ranges where id=p_id for update;
  if not found or r.revision is distinct from p_revision then raise exception 'Saved range changed. Reload before removing it.'; end if;
  if public.current_user_can_manage_department(r.department_id) is not true or public.current_role() is null or public.current_role() not in ('admin','lead') or (public.current_role()='lead' and public.profile_directly_belongs_to_department(r.profile_id,r.department_id) is not true) then raise exception 'Range access changed.' using errcode='42501';end if;
  if public.current_role()='lead' and r.effective_start<(now() at time zone 'Africa/Cairo')::date then raise exception 'Only Admin can remove a historical range.'; end if;
  delete from public.rotation_ranges where id=p_id;
  insert into public.audit_log(actor_id,action,entity_type,entity_id,detail) values(auth.uid(),'rotation.range_removed','profile',r.profile_id::text,jsonb_build_object('from',r.effective_start,'through',r.effective_end));
  return public.get_rotation_ranges();
end $$;

revoke all on function public.rotation_range_rows(uuid[]),public.get_rotation_ranges(),public.save_bounded_rotation_drafts(uuid,jsonb),
  public.remove_rotation_range(uuid,bigint),public.get_schedule_analytics(integer,uuid,boolean),public.reset_person_rotation(uuid) from public,anon,authenticated;
grant execute on function public.get_rotation_ranges(),public.save_bounded_rotation_drafts(uuid,jsonb),public.remove_rotation_range(uuid,bigint),
  public.get_schedule_analytics(integer,uuid,boolean),public.reset_person_rotation(uuid) to authenticated;
select pg_notify('pgrst','reload schema');
commit;
