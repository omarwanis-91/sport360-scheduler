select 'Replacement dates can be recorded before today within the credit window' as check_name,
  pg_get_functiondef('public.book_low_day(uuid,date)'::regprocedure) not like '%p_date < today%'
  and pg_get_functiondef('public.book_low_day(uuid,date)'::regprocedure) like '%p_date <= credit.worked_date%'
  and pg_get_functiondef('public.book_low_day(uuid,date)'::regprocedure) like '%p_date > credit.due_date%' as passed
union all
select 'Booking stays authenticated, team scoped and atomic',
  pg_get_functiondef('public.book_low_day(uuid,date)'::regprocedure) like '%auth.uid() is null%'
  and pg_get_functiondef('public.book_low_day(uuid,date)'::regprocedure) like '%current_user_can_manage_profile%'
  and pg_get_functiondef('public.book_low_day(uuid,date)'::regprocedure) like '%lock_profile_structure%'
  and pg_get_functiondef('public.book_low_day(uuid,date)'::regprocedure) like '%for update%'
union all
select 'Holiday, leave, field work and other credit conflicts remain blocked',
  pg_get_functiondef('public.book_low_day(uuid,date)'::regprocedure) like '%public.holiday_applies%'
  and pg_get_functiondef('public.book_low_day(uuid,date)'::regprocedure) like '%scheduled_status not in (''morning'', ''midday'', ''night'')%'
  and pg_get_functiondef('public.book_low_day(uuid,date)'::regprocedure) like '%c.worked_date = p_date%'
union all
select 'Taken history stays protected and saved dates stay inside their original window',
  pg_get_functiondef('public.book_low_day(uuid,date)'::regprocedure) like '%prior_date < today%'
  and not exists (select 1 from public.low_day_credits
    where replacement_date <= worked_date or replacement_date > due_date)
union all
select 'Only authenticated sessions can execute the booking RPC',
  has_function_privilege('authenticated','public.book_low_day(uuid,date)','EXECUTE')
  and not has_function_privilege('anon','public.book_low_day(uuid,date)','EXECUTE');
