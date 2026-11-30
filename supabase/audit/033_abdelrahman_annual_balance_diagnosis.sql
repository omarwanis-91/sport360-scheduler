-- Read-only incident report. Does not alter the corrected balance or any request.
with target as (
  select id,full_name,annual_balance_year,yearly_vacation_days,annual_carried_days,remaining_vacation_days,updated_at
  from public.employee_profiles where lower(full_name)=lower('Abdelrahman Medhat')
), recent_audit as (
  select a.created_at,a.action,a.entity_type,a.entity_id,
    case when jsonb_typeof(a.detail)='object' then a.detail
      else jsonb_build_object('note','Non-structured activity detail omitted') end detail
  from public.audit_log a where a.created_at>=now()-interval '7 days'
    and (a.entity_id in(select id::text from target)
      or a.entity_id in(select r.id::text from public.vacation_requests r where r.profile_id in(select id from target)))
  order by a.created_at desc limit 30
)
select jsonb_build_object(
  'server_year',public.annual_current_year(),
  'profiles',coalesce((select jsonb_agg(to_jsonb(t)) from target t),'[]'::jsonb),
  'balances',coalesce((select jsonb_agg(to_jsonb(b) order by b.balance_year) from public.annual_balance_years b where b.profile_id in(select id from target)),'[]'::jsonb),
  'requests',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'start',r.start_date,'end',r.end_date,
    'status',r.status,'charge_year',r.charge_year,'deducted_days',r.deducted_days,
    'deducted_days_by_year',r.deducted_days_by_year,'requested_at',r.requested_at,'decided_at',r.decided_at)
    order by r.requested_at desc) from public.vacation_requests r where r.profile_id in(select id from target)),'[]'::jsonb),
  'audit',coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at desc) from recent_audit a),'[]'::jsonb),
  'triggers',coalesce((select jsonb_agg(jsonb_build_object('table',c.relname,'trigger',t.tgname,'enabled',t.tgenabled,
    'definition',pg_get_triggerdef(t.oid))) from pg_trigger t join pg_class c on c.oid=t.tgrelid
    where t.tgrelid in('public.employee_profiles'::regclass,'public.annual_balance_years'::regclass) and not t.tgisinternal),'[]'::jsonb),
  'function_versions',(select jsonb_object_agg(proname,md5(pg_get_functiondef(oid))) from pg_proc
    where pronamespace='public'::regnamespace and proname in
      ('save_admin_profile_details','save_admin_profile_annual','sync_annual_profile_balance',
       'propagate_annual_carry','ensure_annual_balance_year','decide_vacation_request','rollover_profile_annual_balance'))
) as diagnosis;
