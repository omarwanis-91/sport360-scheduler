-- Read-only activation checks after migration 054. All five rows must be true.
select 'Country allowances and private person exceptions are enabled' check_name,
 exists(select 1 from information_schema.columns where table_schema='public' and table_name='holiday_announcements' and column_name='country_allowances')
 and exists(select 1 from pg_class where oid='public.holiday_person_exceptions'::regclass and relrowsecurity)
 and pg_get_functiondef('public.get_time_off_workflow()'::regprocedure) like '%"holidayAllowances":true%' passed
union all select 'Only claimed Admin declares allowances; private helpers cannot be called directly',
 pg_get_functiondef('public.declare_time_off_holiday(jsonb)'::regprocedure) like '%public.is_claimed_user() is not true%'
 and pg_get_functiondef('public.declare_time_off_holiday(jsonb)'::regprocedure) like '%public.current_role() is distinct from ''admin''%'
 and not has_function_privilege('authenticated','public.declare_time_off_holiday(jsonb)','execute')
 and not has_function_privilege('anon','public.time_off_command(text,jsonb)','execute')
 and not has_table_privilege('authenticated','public.holiday_person_exceptions','insert,update,delete,select')
union all select 'Country counts and distinct eligible person exceptions are validated under profile locks',
 pg_get_functiondef('public.declare_time_off_holiday(jsonb)'::regprocedure) like '%Country allowances cannot exceed the official dates%'
 and pg_get_functiondef('public.declare_time_off_holiday(jsonb)'::regprocedure) like '%Choose distinct people for exceptions%'
 and pg_get_functiondef('public.declare_time_off_holiday(jsonb)'::regprocedure) like '%order by id for update%'
 and pg_get_functiondef('public.declare_time_off_holiday(jsonb)'::regprocedure) like '%Person exceptions must use eligible people%'
union all select 'Actual allowance limits grants and planned conversions; saves remain atomic',
 pg_get_functiondef('public.declare_time_off_holiday(jsonb)'::regprocedure) like '%generate_series(1,amount)%'
 and pg_get_functiondef('public.declare_time_off_holiday(jsonb)'::regprocedure) like '%if g.id is null then continue%'
 and pg_get_functiondef('public.time_off_command(text,jsonb)'::regprocedure) like '%pg_advisory_xact_lock(360051)%'
 and pg_get_functiondef('public.time_off_command(text,jsonb)'::regprocedure) like '%''create_holiday''%'
union all select 'Scoped reads, legacy history and removal protections remain enforced',
 pg_get_functiondef('public.get_time_off_workflow()'::regprocedure) like '%public.time_off_access(e.profile_id)%'
 and not has_function_privilege('authenticated','public.get_time_off_workflow_before_country_allowances()','execute')
 and not has_function_privilege('authenticated','public.time_off_command_before_country_allowances(text,jsonb)','execute')
 and pg_get_functiondef('public.remove_time_off_holiday(uuid)'::regprocedure) like '%worked_date is not null or assigned_date<today%'
 and has_function_privilege('authenticated','public.time_off_command(text,jsonb)','execute');
