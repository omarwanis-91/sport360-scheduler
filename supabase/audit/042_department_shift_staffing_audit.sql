-- Read-only activation checks after migration 052. All five rows must be true.
select 'Staffing thresholds are private with RLS enabled' check_name,
 (select relrowsecurity from pg_class where oid='public.department_shift_staffing'::regclass)
 and not has_table_privilege('authenticated','public.department_shift_staffing','SELECT,INSERT,UPDATE,DELETE')
 and not has_table_privilege('anon','public.department_shift_staffing','SELECT,INSERT,UPDATE,DELETE') passed
union all select 'Reads require a claimed profile and department scope',
 pg_get_functiondef('public.get_department_shift_staffing()'::regprocedure) like '%public.is_claimed_user()%'
 and pg_get_functiondef('public.get_department_shift_staffing()'::regprocedure) like '%public.current_user_can_access_department(department_id)%'
union all select 'Only Admin can save thresholds through authenticated RPC',
 pg_get_functiondef('public.save_department_shift_staffing(uuid,jsonb)'::regprocedure) like '%public.current_role() is distinct from ''admin''%'
 and has_function_privilege('authenticated','public.save_department_shift_staffing(uuid,jsonb)','execute')
 and not has_function_privilege('anon','public.save_department_shift_staffing(uuid,jsonb)','execute')
 and not has_function_privilege('anon','public.get_department_shift_staffing()','execute')
union all select 'Per-department atomic saves retain validation and audit history',
 pg_get_functiondef('public.save_department_shift_staffing(uuid,jsonb)'::regprocedure) like '%pg_advisory_xact_lock%'
 and pg_get_functiondef('public.save_department_shift_staffing(uuid,jsonb)'::regprocedure) like '%not d.is_container%'
 and pg_get_functiondef('public.save_department_shift_staffing(uuid,jsonb)'::regprocedure) like '%staffing.thresholds_updated%'
 and (select count(*)>=5 from pg_constraint where conrelid='public.department_shift_staffing'::regclass and contype='c')
union all select 'Thresholds use valid shifts and danger stays below warning',
 not exists(select 1 from public.department_shift_staffing where status_id not in ('morning','midday','night','ground') or (warning_below is null and danger_at_or_below is null) or warning_below not between 0 and 1000 or danger_at_or_below not between 0 and 1000 or danger_at_or_below>=warning_below)
 and has_function_privilege('authenticated','public.get_department_shift_staffing()','execute');
