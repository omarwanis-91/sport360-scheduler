-- Read-only activation checks after migration 046. All five rows must be true.
select 'Reserved leave types and nine country policies exist' as check_name,
  (select count(*)=3 from public.shift_statuses where id in ('special_marriage','special_maternity','special_paternity') and kind='leave')
  and (select count(*)=9 from public.special_leave_policies) as passed
union all
select 'Special Leave tables stay private behind authenticated RPCs',
  not exists (select 1 from unnest(array['special_leave_policies','special_leave_occasions','special_leave_requests','special_leave_request_days']) t
    where has_table_privilege('authenticated','public.'||t,'SELECT,INSERT,UPDATE,DELETE')
      or not (select relrowsecurity from pg_class where oid=('public.'||t)::regclass))
  and has_function_privilege('authenticated','public.get_special_leave()','EXECUTE')
  and not has_function_privilege('anon','public.get_special_leave()','EXECUTE')
  and not has_function_privilege('authenticated','public.special_leave_result(uuid)','EXECUTE')
union all
select 'Admin policies, scoped requests and occasion locking retained',
  pg_get_functiondef('public.save_special_leave_policy(text,text,integer,text)'::regprocedure) like '%Only Admin%'
  and pg_get_functiondef('public.special_leave_can_request(uuid)'::regprocedure) like '%is_claimed_user()%'
  and pg_get_functiondef('public.special_leave_can_request(uuid)'::regprocedure) like '%current_user_can_manage_profile%'
  and pg_get_functiondef('public.decide_special_leave_request(uuid,text)'::regprocedure) like '%lock_profile_structure%'
  and pg_get_functiondef('public.decide_special_leave_request(uuid,text)'::regprocedure) like '%for update%'
union all
select 'Separate allowances, conflict guards and schedule restoration retained',
  pg_get_functiondef('public.decide_special_leave_request(uuid,text)'::regprocedure) not like '%update public.employee_profiles%'
  and pg_get_functiondef('public.decide_special_leave_request(uuid,text)'::regprocedure) not like '%annual_balance_years%'
  and pg_get_functiondef('public.special_leave_dates(uuid,date,date,text)'::regprocedure) like '%s.kind=''leave''%'
  and pg_get_functiondef('public.decide_special_leave_request(uuid,text)'::regprocedure) like '%prior_override%'
  and not exists (select 1 from public.special_leave_occasions o where
    (select coalesce(sum(charged_days),0) from public.special_leave_requests r where r.occasion_id=o.id and r.status='approved')>o.allowance_days)
union all
select 'Approved overrides and reserved statuses are protected',
  exists (select 1 from pg_trigger where tgrelid='public.schedule_overrides'::regclass and tgname='guard_special_leave_override' and tgenabled<>'D')
  and exists (select 1 from pg_trigger where tgrelid='public.shift_statuses'::regclass and tgname='guard_special_leave_status' and tgenabled<>'D')
  and not exists (select 1 from public.special_leave_request_days d
    left join public.schedule_overrides o on o.id=d.override_id
    join public.special_leave_requests r on r.id=d.request_id
    join public.special_leave_occasions c on c.id=r.occasion_id
    where d.active and (r.status<>'approved' or o.id is null or o.status_id<>'special_'||c.type_id
      or o.profile_id<>d.profile_id or o.shift_date<>d.shift_date));
