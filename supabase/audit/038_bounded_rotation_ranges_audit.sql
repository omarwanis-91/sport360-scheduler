-- Read-only activation checks after migration 048. All five rows must be true.
select 'Rotation ranges are private and reads require a claimed profile' as check_name,
  (select relrowsecurity from pg_class where oid='public.rotation_ranges'::regclass)
  and not has_table_privilege('authenticated','public.rotation_ranges','SELECT,INSERT,UPDATE,DELETE')
  and pg_get_functiondef('public.get_rotation_ranges()'::regprocedure) like '%is_claimed_user()%'
  and not has_function_privilege('anon','public.get_rotation_ranges()','EXECUTE') as passed
union all
select 'Inclusive bounds and weekday patterns are valid',
  not exists(select 1 from public.rotation_ranges where effective_end<effective_start or cardinality(pattern)<>7
    or not pattern <@ array['morning','midday','night','weekend']::text[])
  and pg_get_functiondef('public.rotation_status_on(uuid,date)'::regprocedure) like '%between r.effective_start and r.effective_end%'
  and pg_get_functiondef('public.rotation_status_on(uuid,date)'::regprocedure) like '%order by revision desc%'
union all
select 'Range saves preserve ongoing versions and daily exceptions',
  pg_get_functiondef('public.save_bounded_rotation_drafts(uuid,jsonb)'::regprocedure) like '%insert into public.rotation_ranges%'
  and pg_get_functiondef('public.save_bounded_rotation_drafts(uuid,jsonb)'::regprocedure) not like '%update public.rotation_versions%'
  and pg_get_functiondef('public.save_bounded_rotation_drafts(uuid,jsonb)'::regprocedure) not like '%delete from public.schedule_overrides%'
  and pg_get_functiondef('public.save_bounded_rotation_drafts(uuid,jsonb)'::regprocedure) like '%applyPrimary%'
union all
select 'Team scope, past-date permissions and stale-range checks are enforced',
  pg_get_functiondef('public.save_bounded_rotation_drafts(uuid,jsonb)'::regprocedure) like '%profile_directly_belongs_to_department%'
  and pg_get_functiondef('public.save_bounded_rotation_drafts(uuid,jsonb)'::regprocedure) like '%expectedRanges%'
  and pg_get_functiondef('public.save_bounded_rotation_drafts(uuid,jsonb)'::regprocedure) like '%first_date<%'
  and pg_get_functiondef('public.rotation_range_rows(uuid[])'::regprocedure) like '%current_user_can_access_department%'
  and not has_function_privilege('authenticated','public.rotation_range_rows(uuid[])','EXECUTE')
union all
select 'Analytics and full reset include date ranges',
  pg_get_functiondef('public.get_schedule_analytics(integer,uuid,boolean)'::regprocedure) like '%rotationRanges%'
  and pg_get_functiondef('public.reset_person_rotation(uuid)'::regprocedure) like '%delete from public.rotation_ranges%'
  and not has_function_privilege('authenticated','public.get_schedule_analytics_before_ranges(integer,uuid,boolean)','EXECUTE')
  and not has_function_privilege('authenticated','public.reset_person_rotation_before_ranges(uuid)','EXECUTE');
