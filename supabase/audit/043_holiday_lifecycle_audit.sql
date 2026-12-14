-- Read-only activation checks after migration 053. All five rows must be true.
select 'Holiday lifecycle capability and scoped history reads are enabled' check_name,
 exists(select 1 from information_schema.columns where table_schema='public' and table_name='holiday_announcements' and column_name='removed_at')
 and pg_get_functiondef('public.get_time_off_workflow()'::regprocedure) like '%"holidayLifecycle":true%'
 and pg_get_functiondef('public.get_time_off_workflow()'::regprocedure) like '%h.removed_at is null%' passed
union all select 'Only claimed Admin can remove holidays; anonymous commands remain blocked',
 pg_get_functiondef('public.remove_time_off_holiday(uuid)'::regprocedure) like '%public.current_role() is distinct from ''admin''%'
 and pg_get_functiondef('public.time_off_command(text,jsonb)'::regprocedure) like '%public.is_claimed_user()%'
 and not has_function_privilege('anon','public.time_off_command(text,jsonb)','execute')
union all select 'Declaration and allocation commit together under the existing locks',
 pg_get_functiondef('public.time_off_command(text,jsonb)'::regprocedure) like '%p_action=''create_holiday''%'
 and pg_get_functiondef('public.time_off_command(text,jsonb)'::regprocedure) like '%pg_advisory_xact_lock(360051)%'
 and pg_get_functiondef('public.time_off_plan(uuid,date[])'::regprocedure) like '%h.removed_at is null%'
union all select 'Taken/worked days and original planned Annual funding stay protected',
 pg_get_functiondef('public.remove_time_off_holiday(uuid)'::regprocedure) like '%worked_date is not null or assigned_date<today%'
 and pg_get_functiondef('public.remove_time_off_holiday(uuid)'::regprocedure) like '%d.previous_source=''annual''%'
 and pg_get_functiondef('public.remove_time_off_holiday(uuid)'::regprocedure) like '%public.time_off_apply_day(d.id)%'
 and pg_get_functiondef('public.remove_time_off_holiday(uuid)'::regprocedure) like '%holiday.removed%'
union all select 'Private helpers and revoked legacy entitlement cannot bypass lifecycle rules',
 not has_function_privilege('authenticated','public.time_off_command_before_holiday_lifecycle(text,jsonb)','execute')
 and not has_function_privilege('authenticated','public.get_time_off_workflow_before_holiday_lifecycle()','execute')
 and not has_function_privilege('authenticated','public.remove_time_off_holiday(uuid)','execute')
 and exists(select 1 from pg_trigger where not tgisinternal and tgname='guard_removed_holiday_credit')
 and has_function_privilege('authenticated','public.time_off_command(text,jsonb)','execute');
