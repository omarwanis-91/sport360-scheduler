-- Read-only activation checks after migration 050. All five rows must be true.
select 'Marriage Leave is green and Special Leave weekend handling is enabled' check_name,
  exists(select 1 from public.shift_statuses where id='special_marriage' and color='#7edc98')
  and pg_get_functiondef('public.get_special_leave()'::regprocedure) like '%''skipWeekends'',true%' passed
union all
select 'Scheduled weekends are excluded with existing conflict and access guards retained',
  pg_get_functiondef('public.special_leave_dates(uuid,date,date)'::regprocedure) like '%rotation_status_on%'
  and pg_get_functiondef('public.special_leave_dates(uuid,date,date)'::regprocedure) like '%is distinct from ''weekend''%'
  and pg_get_functiondef('public.special_leave_dates(uuid,date,date)'::regprocedure) like '%overlaps leave%'
  and not has_function_privilege('authenticated','public.special_leave_dates(uuid,date,date)','execute')
  and pg_get_functiondef('public.decide_special_leave_request(uuid,text)'::regprocedure) like '%special_leave_can_request%'
union all
select 'Restored weekends retain excluded snapshots and cancellation uses only active dates',
  not exists(select 1 from public.special_leave_request_days where excluded_weekend and active)
  and pg_get_functiondef('public.get_special_leave()'::regprocedure) like '%not d.excluded_weekend%'
  and pg_get_functiondef('public.decide_special_leave_request(uuid,text)'::regprocedure) like '%and active order by shift_date%'
  and pg_get_functiondef('public.decide_special_leave_request(uuid,text)'::regprocedure) like '%prior_override%'
union all
select 'Automatic team copies are scoped, atomic and private',
  (select relrowsecurity from pg_class where oid='public.rotation_range_lead_teams'::regclass)
  and not has_table_privilege('authenticated','public.rotation_range_lead_teams','SELECT,INSERT,UPDATE,DELETE')
  and pg_get_functiondef('public.rotation_range_rows(uuid[])'::regprocedure) like '%leadDaysByDepartment%'
  and pg_get_functiondef('public.rotation_range_rows(uuid[])'::regprocedure) like '%current_user_can_access_department(team)%'
  and pg_get_functiondef('public.save_scoped_rotation_drafts(uuid,jsonb)'::regprocedure) like '%expectedRanges%'
  and pg_get_functiondef('public.save_scoped_rotation_drafts(uuid,jsonb)'::regprocedure) like '%first_date<%'
  and pg_get_functiondef('public.save_scoped_rotation_drafts(uuid,jsonb)'::regprocedure) like '%order by d.id for update%'
union all
select 'Annual/Sick isolation, catalog history and authenticated entry points remain enforced',
  pg_get_functiondef('public.decide_special_leave_request(uuid,text)'::regprocedure) not like '%update public.employee_profiles%'
  and pg_get_functiondef('public.remove_special_leave_type(text)'::regprocedure) like '%set active=false%'
  and not has_function_privilege('authenticated','public.save_scoped_rotation_drafts_before_copy(uuid,jsonb)','execute')
  and not has_function_privilege('anon','public.save_scoped_rotation_drafts(uuid,jsonb)','execute')
  and has_function_privilege('authenticated','public.save_scoped_rotation_drafts(uuid,jsonb)','execute');
