-- Read-only checks after migration 055. All five rows must be true.
select 'Disabled and equal staffing thresholds are supported' check_name,
 pg_get_functiondef('public.save_department_shift_staffing(uuid,jsonb)'::regprocedure) like '%warning=0 and danger=0%'
 and pg_get_functiondef('public.save_department_shift_staffing(uuid,jsonb)'::regprocedure) like '%item->>''enabled''%'
 and exists(select 1 from pg_constraint where conrelid='public.department_shift_staffing'::regclass and conname='staffing_warning_danger_order' and pg_get_constraintdef(oid) like '%danger_at_or_below <= warning_below%') passed
union all select 'Staffing remains private and Admin-only',
 exists(select 1 from pg_class where oid='public.department_shift_staffing'::regclass and relrowsecurity)
 and not has_table_privilege('authenticated','public.department_shift_staffing','insert,update,delete')
 and pg_get_functiondef('public.save_department_shift_staffing(uuid,jsonb)'::regprocedure) like '%public.current_role() is distinct from ''admin''%'
union all select 'Lead grid saves are authenticated and atomic under ordered locks',
 pg_get_functiondef('public.save_daily_lead_assignments(jsonb)'::regprocedure) like '%public.is_claimed_user() is not true%'
 and pg_get_functiondef('public.save_daily_lead_assignments(jsonb)'::regprocedure) like '%pg_advisory_xact_lock(360051)%'
 and pg_get_functiondef('public.save_daily_lead_assignments(jsonb)'::regprocedure) like '%order by id for update%'
 and not has_function_privilege('anon','public.save_daily_lead_assignments(jsonb)','execute')
union all select 'Department scope, past-date and availability guards are retained',
 pg_get_functiondef('public.save_daily_lead_assignments(jsonb)'::regprocedure) like '%public.current_user_can_manage_department(dept) is not true%'
 and pg_get_functiondef('public.save_daily_lead_assignments(jsonb)'::regprocedure) like '%dt<today%'
 and pg_get_functiondef('public.save_daily_lead_assignments(jsonb)'::regprocedure) like '%public.daily_lead_available(pid,dt) is not true%'
 and pg_get_functiondef('public.daily_lead_available(uuid,date)'::regprocedure) like '%s.id<>''ground''%'
union all select 'Private availability helper and holiday/leave protections remain enforced',
 not has_function_privilege('authenticated','public.daily_lead_available(uuid,date)','execute')
 and pg_get_functiondef('public.daily_lead_available(uuid,date)'::regprocedure) like '%public.holiday_applies(h,p_profile)%'
 and has_function_privilege('authenticated','public.save_daily_lead_assignments(jsonb)','execute')
 and pg_get_functiondef('public.save_daily_lead_assignments(jsonb)'::regprocedure) not like '%update public.annual_balance_years%';
