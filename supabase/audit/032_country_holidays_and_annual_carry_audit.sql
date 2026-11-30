-- Read-only. Run after migration 043; all five rows should be true before merging.
select 'Country, carry and charging-year columns are installed' check_name,
  (select count(*)=7 from information_schema.columns where table_schema='public' and
    ((table_name='employee_profiles' and column_name in ('based_in','annual_carried_days'))
    or (table_name='annual_balance_years' and column_name='carried_days')
    or (table_name='vacation_requests' and column_name='charge_year')
    or (table_name in ('public_holidays','holiday_entitlements') and column_name='eligible_countries')
    or (table_name='annual_balance_years' and column_name='remaining_days'))) passed
union all select 'Remaining balances permit negatives; allowance stays non-negative',
  not exists(select 1 from pg_constraint where conname in
    ('employee_profiles_remaining_vacation_days_check','annual_balance_years_remaining_days_check'))
  and exists(select 1 from pg_constraint where conrelid='public.annual_balance_years'::regclass
    and pg_get_constraintdef(oid) like '%allowance_days >= 0%')
union all select 'Carry, profile and request guards are active',
  (select count(*)=3 from pg_trigger where not tgisinternal and tgenabled='O'
    and tgname in ('propagate_annual_carry','guard_profile_country_and_carry','guard_annual_charge_year'))
union all select 'Private helpers remain inaccessible; scoped entry points are available',
  not has_function_privilege('authenticated','public.propagate_annual_carry()','execute')
  and not has_function_privilege('authenticated','public.get_low_day_calendar_042()','execute')
  and not has_function_privilege('anon','public.get_low_day_calendar()','execute')
  and has_function_privilege('authenticated','public.save_country_scheduler_holiday(uuid,text,jsonb,boolean,integer,uuid[],text[])','execute')
  and has_function_privilege('authenticated','public.save_admin_profile_details(uuid,text,text,text,text,text,uuid[],text,integer,integer,uuid,integer,integer,integer,uuid,text,integer,integer)','execute')
union all select 'Profile mirrors match the current yearly ledger',
  not exists(select 1 from public.employee_profiles p left join public.annual_balance_years b
    on b.profile_id=p.id and b.balance_year=p.annual_balance_year
    where b.profile_id is null or p.remaining_vacation_days is distinct from b.remaining_days
      or p.annual_carried_days is distinct from b.carried_days);
