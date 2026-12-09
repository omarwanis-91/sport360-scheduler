-- Read-only activation checks after migration 051. All five rows must be true.
select 'Private workflow tables and authenticated read access' check_name,
  (select count(*)=6 and bool_and(relrowsecurity) from pg_class where oid=any(array[
    'public.holiday_window_policies'::regclass,'public.holiday_announcements'::regclass,
    'public.holiday_day_grants'::regclass,'public.time_off_requests'::regclass,
    'public.time_off_days'::regclass,'public.time_off_events'::regclass]))
  and not exists(select 1 from unnest(array['holiday_window_policies','holiday_announcements','holiday_day_grants','time_off_requests','time_off_days','time_off_events']) t
    where has_table_privilege('authenticated','public.'||t,'SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('anon','public.'||t,'SELECT,INSERT,UPDATE,DELETE'))
  and has_function_privilege('authenticated','public.get_time_off_workflow()','execute')
  and not has_function_privilege('anon','public.get_time_off_workflow()','execute')
  and pg_get_functiondef('public.get_time_off_workflow()'::regprocedure) like '%''enabled'',true%' passed
union all
select 'Country eligibility, full entitlement and dated deadline snapshots',
  pg_get_functiondef('public.time_off_command(text,jsonb)'::regprocedure) like '%based_in=any(countries)%'
  and pg_get_functiondef('public.time_off_command(text,jsonb)'::regprocedure) like '%effective_from<=dates[1]%'
  and pg_get_functiondef('public.time_off_command(text,jsonb)'::regprocedure) like '%generate_series(1,h.entitlement)%'
  and not exists(select 1 from public.holiday_day_grants g join public.holiday_announcements h on h.id=g.holiday_id
    where not h.legacy group by g.holiday_id,g.profile_id,h.entitlement having count(*)<>h.entitlement)
  and exists(select 1 from public.holiday_window_policies where effective_from='1900-01-01')
union all
select 'Own requests, scoped decisions and locked exact-date reservations',
  pg_get_functiondef('public.time_off_command(text,jsonb)'::regprocedure) like '%time_off_access(pid)%'
  and pg_get_functiondef('public.time_off_command(text,jsonb)'::regprocedure) like '%time_off_manage(r.profile_id)%'
  and pg_get_functiondef('public.time_off_command(text,jsonb)'::regprocedure) like '%pg_advisory_xact_lock(360051)%'
  and not has_function_privilege('anon','public.time_off_command(text,jsonb)','execute')
  and has_function_privilege('authenticated','public.time_off_command(text,jsonb)','execute')
  and (select count(*)=3 from pg_indexes where schemaname='public' and indexname in ('time_off_one_active_date','time_off_one_grant','time_off_one_low_day') and indexdef like 'CREATE UNIQUE INDEX%')
  and not has_function_privilege('authenticated','public.time_off_plan(uuid,date[])','execute')
union all
select 'Holiday and Low Days cascade, late requests and planned Annual restoration',
  pg_get_functiondef('public.time_off_plan(uuid,date[])'::regprocedure) like '%''late_holiday''%'
  and pg_get_functiondef('public.time_off_plan(uuid,date[])'::regprocedure) like '%credit.holiday_grant_id is null%'
  and pg_get_functiondef('public.time_off_command(text,jsonb)'::regprocedure) like '%request.intent=''planned_holiday''%'
  and pg_get_functiondef('public.time_off_command(text,jsonb)'::regprocedure) like '%dayrow.day>=today%'
  and pg_get_functiondef('public.time_off_release_day(uuid)'::regprocedure) like '%refund_worked_annual%'
  and pg_get_functiondef('public.time_off_apply_day(uuid)'::regprocedure) like '%r.charge_year%'
union all
select 'Legacy bookings, protected history and no duplicate worked-holiday credit',
  not exists(select 1 from public.holiday_day_grants g join public.low_day_credits c on c.id=g.legacy_credit_id where c.holiday_grant_id is distinct from g.id)
  and (select count(*)=6 from pg_trigger where not tgisinternal and tgname in ('guard_time_off_child','guard_time_off_credit','guard_time_off_override','guard_time_off_overlap'))
  and pg_get_functiondef('public.confirm_low_day_work(uuid,date,text,text)'::regprocedure) like '%time_off_assign_grant(g.id,null)%'
  and not has_function_privilege('authenticated','public.confirm_low_day_work_before_time_off(uuid,date,text,text)','execute')
  and not exists(select 1 from pg_proc where pronamespace='public'::regnamespace and proname like 'save_%holiday%' and has_function_privilege('authenticated',oid,'execute'));
