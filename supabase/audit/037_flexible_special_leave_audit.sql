-- Read-only checks after migration 047. All five rows must be true.
select 'Special Leave catalog is private and version 2 is enabled' as check_name,
  (select relrowsecurity from pg_class where oid='public.special_leave_types'::regclass)
  and not has_table_privilege('authenticated','public.special_leave_types','SELECT,INSERT,UPDATE,DELETE')
  and pg_get_functiondef('public.get_special_leave()'::regprocedure) like '%''catalogVersion'',2%' as passed
union all
select 'Only Admin manages types; new requests require an active type',
  pg_get_functiondef('public.add_special_leave_type(text)'::regprocedure) like '%Only Admin%'
  and pg_get_functiondef('public.remove_special_leave_type(text)'::regprocedure) like '%Only Admin%'
  and pg_get_functiondef('public.submit_special_leave_request(uuid,text,date,date,text)'::regprocedure) like '%not t.active%'
  and pg_get_functiondef('public.submit_special_leave_request(uuid,text,date,date,text)'::regprocedure) like '%for share%'
union all
select 'Allowance policies and the old submission API cannot be used',
  not has_function_privilege('authenticated','public.save_special_leave_policy(text,text,integer,text)','EXECUTE')
  and not has_function_privilege('authenticated','public.submit_special_leave_request(uuid,text,date,date,date,text)','EXECUTE')
  and pg_get_functiondef('public.decide_special_leave_request(uuid,text)'::regprocedure) not like '%allowance%'
  and pg_get_functiondef('public.submit_special_leave_request(uuid,text,date,date,text)'::regprocedure) not like '%special_leave_occasions%'
union all
select 'Recorded type identities and protected leave days remain intact',
  not exists(select 1 from public.special_leave_requests r join public.special_leave_types t on t.id=r.type_id
    where r.type_label<>t.label or r.status_id<>t.status_id)
  and not exists(select 1 from public.special_leave_request_days d join public.special_leave_requests r on r.id=d.request_id
    left join public.schedule_overrides o on o.id=d.override_id where d.active and
      (r.status<>'approved' or o.id is null or o.status_id<>r.status_id or o.shift_date<>d.shift_date or o.profile_id<>d.profile_id))
  and pg_get_functiondef('public.remove_special_leave_type(text)'::regprocedure) like '%set active=false%'
union all
select 'Scoped decisions, restoration and Annual/Sick isolation remain enforced',
  has_function_privilege('authenticated','public.submit_special_leave_request(uuid,text,date,date,text)','EXECUTE')
  and not has_function_privilege('anon','public.submit_special_leave_request(uuid,text,date,date,text)','EXECUTE')
  and not has_function_privilege('authenticated','public.special_leave_type_result()','EXECUTE')
  and pg_get_functiondef('public.decide_special_leave_request(uuid,text)'::regprocedure) like '%special_leave_can_request%'
  and pg_get_functiondef('public.decide_special_leave_request(uuid,text)'::regprocedure) like '%prior_override%'
  and pg_get_functiondef('public.decide_special_leave_request(uuid,text)'::regprocedure) not like '%update public.employee_profiles%';
