select 'Display scope is returned for Scheduler' as check_name,
  pg_get_functiondef('public.get_profile_schedule_placements()'::regprocedure)
    like '%schedulerVisibility%' as passed
union all
select 'Only claimed viewers with profile access receive display rows',
  pg_get_functiondef('public.get_profile_schedule_placements()'::regprocedure) like '%auth.uid() is not null%'
  and pg_get_functiondef('public.get_profile_schedule_placements()'::regprocedure) like '%public.is_claimed_user()%'
  and pg_get_functiondef('public.get_profile_schedule_placements()'::regprocedure) like '%current_user_can_read_profile%'
union all
select 'Display scope redacts departments outside viewer access',
  pg_get_functiondef('public.get_profile_schedule_placements()'::regprocedure)
    like '%case when public.current_user_can_access_department(p.department_id)%'
  and pg_get_functiondef('public.get_profile_schedule_placements()'::regprocedure)
    like '%else ''{}''::uuid[] end%'
union all
select 'Saved placements still reference valid shared memberships',
  not exists (select 1 from public.profile_schedule_placements p
    where cardinality(public.profile_team_ids(p.profile_id)) < 2
      or p.department_id <> all(public.profile_team_ids(p.profile_id)))
union all
select 'Placement tables stay private and the read RPC requires authentication',
  not has_table_privilege('authenticated','public.profile_schedule_placements','SELECT,INSERT,UPDATE,DELETE')
  and has_function_privilege('authenticated','public.get_profile_schedule_placements()','EXECUTE')
  and not has_function_privilege('anon','public.get_profile_schedule_placements()','EXECUTE');
