-- Apply and pass audit 032 before deploying the matching client.
-- Existing opening balances, approved charges and holiday allocations remain intact.
begin;

alter table public.employee_profiles
  add column based_in text check (based_in in ('KSA','UAE','EGY')),
  add column annual_carried_days integer not null default 0;
alter table public.employee_profiles drop constraint employee_profiles_remaining_vacation_days_check;
alter table public.annual_balance_years drop constraint annual_balance_years_remaining_days_check;
alter table public.annual_balance_years add column carried_days integer not null default 0;
alter table public.vacation_requests add column charge_year integer check (charge_year between 1900 and 9999);
alter table public.public_holidays add column eligible_countries text[];
alter table public.holiday_entitlements add column eligible_countries text[];

-- Carry changes cascade only through years that have actually renewed. Advance reservations
-- retain their own allowance until rollover adds the previous year's net remainder once.
create function public.propagate_annual_carry() returns trigger
language plpgsql security definer set search_path=public as $$
declare prior_action text:=current_setting('sport360.annual_action',true);
begin
  if new.remaining_days is distinct from old.remaining_days then
    update public.annual_balance_years set
      remaining_days=remaining_days+new.remaining_days-old.remaining_days,
      carried_days=carried_days+new.remaining_days-old.remaining_days,updated_at=now()
    where profile_id=new.profile_id and balance_year=new.balance_year+1 and source='renewal';
  end if;
  perform set_config('sport360.annual_action','approval',true);
  update public.employee_profiles set remaining_vacation_days=new.remaining_days,
    annual_carried_days=new.carried_days,updated_at=now()
  where id=new.profile_id and annual_balance_year=new.balance_year
    and (remaining_vacation_days is distinct from new.remaining_days or annual_carried_days is distinct from new.carried_days);
  perform set_config('sport360.annual_action',coalesce(prior_action,''),true);
  return null;
end $$;
create trigger propagate_annual_carry after update of remaining_days,carried_days
on public.annual_balance_years for each row execute function public.propagate_annual_carry();

create or replace function public.rollover_profile_annual_balance(p_profile_id uuid)
returns void language plpgsql security definer set search_path=public as $$
declare p public.employee_profiles; b public.annual_balance_years; y integer; carry integer;
  target_year integer:=public.annual_current_year(); prior_action text:=current_setting('sport360.annual_action',true);
begin
  select * into strict p from public.employee_profiles where id=p_profile_id for update;
  if p.annual_balance_year>=target_year then return; end if;
  perform set_config('sport360.annual_action','renewal',true);
  for y in p.annual_balance_year+1..target_year loop
    select remaining_days into strict carry from public.annual_balance_years where profile_id=p.id and balance_year=y-1;
    b:=public.ensure_annual_balance_year(p.id,y);
    update public.annual_balance_years set remaining_days=remaining_days+carry-carried_days,
      carried_days=carry,source='renewal',updated_at=now() where profile_id=p.id and balance_year=y returning * into b;
    insert into public.audit_log(actor_id,action,entity_type,entity_id,detail)
    values(null,'annual.year_renewed','profile',p.id::text,jsonb_build_object(
      'year',y,'allowance',b.allowance_days,'carried',carry,'remaining',b.remaining_days,'timezone','Africa/Cairo',
      'message',format('%s Annual renewed: %s allowance + %s carried; %s available',y,b.allowance_days,carry,b.remaining_days)));
  end loop;
  update public.employee_profiles set annual_balance_year=target_year,
    remaining_vacation_days=b.remaining_days,annual_carried_days=b.carried_days,updated_at=now() where id=p.id;
  perform set_config('sport360.annual_action',coalesce(prior_action,''),true);
end $$;

create function public.guard_profile_country_and_carry() returns trigger
language plpgsql security definer set search_path=public as $$
begin
  if tg_op='UPDATE' and new.based_in is distinct from old.based_in
    and auth.uid() is not null and public.current_role() is distinct from 'admin' then
    raise exception 'Only Admin can change Based in.' using errcode='42501';
  end if;
  if tg_op='UPDATE' and new.annual_carried_days is distinct from old.annual_carried_days
    and coalesce(current_setting('sport360.annual_action',true),'') not in ('approval','renewal') then
    if public.current_role() is distinct from 'admin' or old.annual_balance_year<>2026
      or coalesce(current_setting('sport360.annual_edit_year',true),'')<>old.annual_balance_year::text then
      raise exception 'Only Admin can enter the opening 2025 carry into 2026.' using errcode='42501';
    end if;
  end if;
  return new;
end $$;
create trigger guard_profile_country_and_carry before update of based_in,annual_carried_days
on public.employee_profiles for each row execute function public.guard_profile_country_and_carry();

-- Atomic extension of the existing stale-guarded profile and placement save.
create function public.save_admin_profile_details(
  p_profile_id uuid,p_employee_code text,p_email text,p_full_name text,p_title text,p_seniority_level text,
  p_department_ids uuid[],p_photo_url text,p_yearly_vacation_days integer,p_remaining_vacation_days integer,p_user_id uuid,
  p_expected_balance_year integer,p_expected_allowance integer,p_expected_remaining integer,p_schedule_department_id uuid,
  p_based_in text,p_carried_days integer,p_expected_carried integer
) returns public.employee_profiles language plpgsql security definer set search_path=public as $$
declare p public.employee_profiles; prior_edit text:=current_setting('sport360.annual_edit_year',true);
begin
  if auth.uid() is null or public.current_role() is distinct from 'admin' then raise exception 'Only Admin can edit this profile.' using errcode='42501'; end if;
  select * into strict p from public.employee_profiles where id=p_profile_id for update;
  if p_based_in is null or p_based_in not in ('KSA','UAE','EGY') then raise exception 'Choose KSA, UAE or Egypt.'; end if;
  if p_expected_carried is distinct from p.annual_carried_days then raise exception 'Annual carry changed. Refresh before editing.'; end if;
  if p_carried_days is null or (p.annual_balance_year<>2026 and p_carried_days<>p.annual_carried_days) then
    raise exception 'Carry after 2026 is calculated automatically.';
  end if;
  perform public.save_admin_profile_with_schedule_placement(p_profile_id,p_employee_code,p_email,p_full_name,p_title,
    p_seniority_level,p_department_ids,p_photo_url,p_yearly_vacation_days,p_remaining_vacation_days,p_user_id,
    p_expected_balance_year,p_expected_allowance,p_expected_remaining,p_schedule_department_id);
  perform set_config('sport360.annual_edit_year',p.annual_balance_year::text,true);
  update public.employee_profiles set based_in=p_based_in,annual_carried_days=p_carried_days where id=p.id returning * into p;
  perform set_config('sport360.annual_edit_year',coalesce(prior_edit,''),true);
  insert into public.audit_log(actor_id,action,entity_type,entity_id,detail)
    values(auth.uid(),'profile.location_balance_updated','profile',p.id::text,
      jsonb_build_object('based_in',p.based_in,'year',p.annual_balance_year,'carried',p.annual_carried_days,'remaining',p.remaining_vacation_days));
  return p;
end $$;

create function public.create_admin_profile_details(
  p_profile_id uuid,p_email text,p_full_name text,p_seniority_level text,p_department_ids uuid[],p_photo_url text,
  p_yearly_vacation_days integer,p_remaining_vacation_days integer,p_schedule_department_id uuid,p_based_in text,p_carried_days integer
) returns public.employee_profiles language plpgsql security definer set search_path=public as $$
declare p public.employee_profiles; prior_edit text:=current_setting('sport360.annual_edit_year',true);
begin
  if auth.uid() is null or public.current_role() is distinct from 'admin' then raise exception 'Only Admin can create profiles.' using errcode='42501'; end if;
  if p_based_in is null or p_based_in not in ('KSA','UAE','EGY') or p_carried_days is null then raise exception 'Choose KSA, UAE or Egypt and a carry balance.'; end if;
  if public.annual_current_year()<>2026 and p_carried_days<>0 then raise exception 'Opening carry can only be entered for 2026.'; end if;
  p:=public.create_admin_team_profile_with_schedule_placement(p_profile_id,p_email,p_full_name,p_seniority_level,
    p_department_ids,p_photo_url,p_yearly_vacation_days,p_remaining_vacation_days,p_schedule_department_id);
  perform set_config('sport360.annual_edit_year',p.annual_balance_year::text,true);
  update public.employee_profiles set based_in=p_based_in,annual_carried_days=p_carried_days where id=p.id returning * into p;
  perform set_config('sport360.annual_edit_year',coalesce(prior_edit,''),true);
  return p;
end $$;

-- A null charge_year preserves the date-year allocation of legacy requests.
create function public.guard_annual_charge_year() returns trigger
language plpgsql security definer set search_path=public as $$
declare first_year integer;
begin
  if tg_op='UPDATE' and (old.status<>'pending' or new.profile_id<>old.profile_id) and new.charge_year is distinct from old.charge_year then
    raise exception 'The charged year of a decided request cannot be changed.';
  end if;
  if new.charge_year is not null then
    select min(balance_year) into first_year from public.annual_balance_years where profile_id=new.profile_id;
    if new.charge_year<coalesce(first_year,public.annual_current_year()) or new.charge_year>public.annual_current_year()+1 then
      raise exception 'Choose a tracked balance year through next year.';
    end if;
  end if;
  return new;
end $$;
create trigger guard_annual_charge_year before insert or update of charge_year,profile_id
on public.vacation_requests for each row execute function public.guard_annual_charge_year();

create function public.save_country_scheduler_holiday(
  p_batch uuid,p_name text,p_cells jsonb,p_delete boolean,p_days integer,p_profile_ids uuid[],p_countries text[]
) returns jsonb language plpgsql security definer set search_path=public as $$
declare batch uuid:=p_batch; eligible uuid[]; prior_batches uuid[];
begin
  if auth.uid() is null or public.is_claimed_user() is not true or public.current_role() is distinct from 'admin' then
    raise exception 'Only Admin can manage holidays.' using errcode='42501'; end if;
  perform pg_advisory_xact_lock(360036);
  if p_delete then return public.save_entitled_scheduler_holiday(p_batch,p_name,p_cells,true,p_days,p_profile_ids); end if;
  if p_countries is null or cardinality(p_countries)=0 or array_position(p_countries,null) is not null
    or not p_countries<@array['KSA','UAE','EGY']::text[] then raise exception 'Choose the countries eligible for this holiday.'; end if;
  -- Lock the same people before reading country, so a concurrent profile edit cannot change eligibility mid-save.
  perform 1 from public.employee_profiles where id=any(p_profile_ids)
    or id in(select (c->>'profile_id')::uuid from jsonb_array_elements(p_cells)c) order by id for update;
  select array_agg(id order by id) into eligible from public.employee_profiles
    where (id=any(p_profile_ids) or id in(select (c->>'profile_id')::uuid from jsonb_array_elements(p_cells)c))
      and (based_in=any(p_countries) or array['KSA','UAE','EGY']::text[]<@p_countries);
  if exists(select 1 from jsonb_array_elements(p_cells)c where not coalesce((c->>'profile_id')::uuid=any(eligible),false)) then
    raise exception 'A selected person is not based in an eligible country. Refresh the holiday selection.'; end if;
  select coalesce(array_agg(distinct batch_id),'{}'::uuid[]) into prior_batches from public.public_holidays where batch_id is not null;
  perform public.save_entitled_scheduler_holiday(p_batch,p_name,p_cells,false,p_days,eligible);
  if batch is null then select distinct batch_id into strict batch from public.public_holidays where batch_id is not null and not batch_id=any(prior_batches); end if;
  update public.public_holidays set eligible_countries=p_countries where batch_id=batch;
  update public.holiday_entitlements set eligible_countries=p_countries where batch_id=batch;
  return public.get_low_day_calendar();
end $$;

alter function public.get_low_day_calendar() rename to get_low_day_calendar_042;
create function public.get_low_day_calendar() returns jsonb
language plpgsql stable security definer set search_path=public as $$
declare result jsonb;
begin
  result:=public.get_low_day_calendar_042();
  return result||jsonb_build_object('countryHolidaysEnabled',true,'annualCarryEnabled',true,
    'holidays',coalesce((select jsonb_agg(row||jsonb_build_object('eligibleCountries',h.eligible_countries,'eligibleProfileIds',case when e.batch_id is null then null else array(select p.id from public.employee_profiles p where p.id=any(e.profile_ids) and public.current_user_can_read_profile(p.id)) end))
      from jsonb_array_elements(result->'holidays')row join public.public_holidays h on h.id=(row->>'id')::uuid left join public.holiday_entitlements e on e.batch_id=h.batch_id),'[]'::jsonb),
    'holidayEntitlements',coalesce((select jsonb_agg(row||jsonb_build_object('eligibleCountries',e.eligible_countries))
      from jsonb_array_elements(result->'holidayEntitlements')row join public.holiday_entitlements e on e.batch_id=(row->>'batchId')::uuid),'[]'::jsonb));
end $$;

-- Function replacements below preserve existing authorization and transaction boundaries.


create or replace function public.guard_annual_profile_balance()
returns trigger language plpgsql security definer set search_path=public
as $$
declare action text:=coalesce(current_setting('sport360.annual_action',true),'');
begin
  if tg_op='INSERT' then new.annual_balance_year:=public.annual_current_year(); return new; end if;
  if new.annual_balance_year is distinct from old.annual_balance_year and action<>'renewal' then
    raise exception 'Balance year is managed automatically';
  end if;
  if new.yearly_vacation_days is distinct from old.yearly_vacation_days
    or new.remaining_vacation_days is distinct from old.remaining_vacation_days then
    if action not in ('renewal','approval') then
      if old.annual_balance_year<>public.annual_current_year() then
        raise exception 'Annual balance year changed. Refresh before editing';
      end if;
      if auth.uid() is not null and (
        public.current_role()<>'admin' or
        coalesce(current_setting('sport360.annual_edit_year',true),'')<>old.annual_balance_year::text
      ) then raise exception 'Refresh the updated app before changing Annual balances'; end if;
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.sync_annual_profile_balance()
returns trigger language plpgsql security definer set search_path=public
as $$
begin
  insert into public.annual_balance_years(profile_id,balance_year,allowance_days,remaining_days,carried_days,source)
  values(new.id,new.annual_balance_year,new.yearly_vacation_days,new.remaining_vacation_days,new.annual_carried_days,'opening')
  on conflict(profile_id,balance_year) do update set allowance_days=excluded.allowance_days,
    remaining_days=excluded.remaining_days,carried_days=excluded.carried_days,updated_at=now();
  update public.annual_balance_years set remaining_days=remaining_days+new.yearly_vacation_days-allowance_days,
    allowance_days=new.yearly_vacation_days,updated_at=now()
  where profile_id=new.id and balance_year>new.annual_balance_year and allowance_days<>new.yearly_vacation_days;
  if tg_op='UPDATE' and coalesce(current_setting('sport360.annual_action',true),'') not in ('renewal','approval')
    and (old.yearly_vacation_days is distinct from new.yearly_vacation_days
      or old.remaining_vacation_days is distinct from new.remaining_vacation_days) then
    insert into public.audit_log(actor_id,action,entity_type,entity_id,detail)
    values(auth.uid(),'annual.balance_adjusted','profile',new.id::text,jsonb_build_object(
      'year',new.annual_balance_year,'previous_allowance',old.yearly_vacation_days,
      'allowance',new.yearly_vacation_days,'previous_remaining',old.remaining_vacation_days,'remaining',new.remaining_vacation_days,
      'message',format('%s Annual balance: %s/%s to %s/%s days left',new.annual_balance_year,
        old.remaining_vacation_days,old.yearly_vacation_days,new.remaining_vacation_days,new.yearly_vacation_days)));
  end if;
  return new;
end;
$$;

drop trigger sync_annual_profile_balance on public.employee_profiles;
create trigger sync_annual_profile_balance after insert or update of annual_balance_year,yearly_vacation_days,remaining_vacation_days,annual_carried_days on public.employee_profiles for each row execute function public.sync_annual_profile_balance();

create or replace function public.save_admin_profile_annual(
  p_profile_id uuid,p_employee_code text,p_email text,p_full_name text,p_title text,p_seniority_level text,
  p_department_ids uuid[],p_photo_url text,p_yearly_vacation_days integer,p_remaining_vacation_days integer,p_user_id uuid,
  p_expected_balance_year integer,p_expected_allowance integer,p_expected_remaining integer
)
returns public.employee_profiles language plpgsql security definer set search_path=public
as $$
declare p public.employee_profiles; result public.employee_profiles;
  prior_edit text:=current_setting('sport360.annual_edit_year',true);
begin
  if auth.uid() is null or public.current_role()<>'admin' then raise exception 'Only Admins can update employee profiles'; end if;
  perform public.rollover_profile_annual_balance(p_profile_id);
  select * into strict p from public.employee_profiles where id=p_profile_id for update;
  if p_expected_balance_year is distinct from p.annual_balance_year
    or p_expected_allowance is distinct from p.yearly_vacation_days
    or p_expected_remaining is distinct from p.remaining_vacation_days then
    raise exception 'Annual balance changed. Refresh before editing so approved leave is preserved';
  end if;
  if p_yearly_vacation_days is null or p_remaining_vacation_days is null
    or p_yearly_vacation_days<0 then raise exception 'Annual allowance must be non-negative; remaining days may be negative'; end if;
  perform set_config('sport360.annual_edit_year',p.annual_balance_year::text,true);
  result:=public.save_admin_profile(p_profile_id,p_employee_code,p_email,p_full_name,p_title,p_seniority_level,
    p_department_ids,p_photo_url,p_yearly_vacation_days,p_remaining_vacation_days,p_user_id);
  perform set_config('sport360.annual_edit_year',coalesce(prior_edit,''),true);
  return result;
end;
$$;

create or replace function public.decide_vacation_request(p_request_id uuid,p_decision public.vacation_status)
returns public.vacation_requests language plpgsql security definer set search_path=public
as $$
declare r public.vacation_requests; p public.employee_profiles; b public.annual_balance_years;
  part record; dates date[]; charges jsonb:='{}'; result public.vacation_requests;
  prior_action text:=current_setting('sport360.annual_action',true);
begin
  if auth.uid() is null or not public.is_claimed_user() then raise exception 'Authentication required'; end if;
  if p_decision not in ('approved','rejected') then raise exception 'Decision must be approved or rejected'; end if;
  select * into strict r from public.vacation_requests where id=p_request_id for update;
  if r.status<>'pending' then raise exception 'Only pending vacation requests can be decided'; end if;
  select * into strict p from public.employee_profiles where id=r.profile_id for update;
  if not (public.current_role()='admin' or (public.current_role()='lead' and public.current_user_can_manage_profile(p.id))) then
    raise exception 'Not allowed to decide this vacation request';
  end if;
  if p_decision='approved' then
    perform public.rollover_profile_annual_balance(p.id);
    select array_agg(shift_date order by shift_date) into dates from public.annual_eligible_dates(p.id,r.start_date,r.end_date);
    if coalesce(cardinality(dates),0)=0 then raise exception 'No eligible working days remain in this annual request'; end if;
    for part in select coalesce(r.charge_year,extract(year from day)::integer) y,count(*)::integer days from unnest(dates) day group by 1 order by 1 loop
      b:=public.ensure_annual_balance_year(p.id,part.y);
      update public.annual_balance_years set remaining_days=remaining_days-part.days,updated_at=now()
      where profile_id=p.id and balance_year=part.y;
      charges:=charges || jsonb_build_object(part.y::text,part.days);
    end loop;
    perform set_config('sport360.annual_action','approval',true);
    update public.employee_profiles set remaining_vacation_days=ledger.remaining_days,updated_at=now()
    from public.annual_balance_years ledger where employee_profiles.id=p.id
      and ledger.profile_id=p.id and ledger.balance_year=employee_profiles.annual_balance_year;
    perform set_config('sport360.annual_action',coalesce(prior_action,''),true);
    insert into public.schedule_overrides(profile_id,shift_date,status_id,note,created_by)
    select p.id,day,'vacation','Vacation request '||r.id::text,auth.uid() from unnest(dates) day
    on conflict(profile_id,shift_date) do update set status_id=excluded.status_id,note=excluded.note,updated_at=now()
    where schedule_overrides.status_id not in ('weekend','sick','vacation');
  end if;
  update public.vacation_requests set status=p_decision,decided_by=auth.uid(),decided_at=now(),
    deducted_days=case when p_decision='approved' then cardinality(dates) else 0 end,
    deducted_days_by_year=charges where id=r.id returning * into result;
  return result;
end;
$$;

create or replace function public.refund_worked_annual(p_profile uuid, p_date date, p_note text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  request public.vacation_requests;
  balance public.annual_balance_years;
  yr integer := extract(year from p_date);
  charge integer;
  legacy boolean;
  prior_action text := current_setting('sport360.annual_action', true);
begin
  select * into request from public.vacation_requests r
    where r.profile_id = p_profile and r.status = 'approved' and p_date between r.start_date and r.end_date
      and p_note = 'Vacation request ' || r.id::text for update;
  if not found or request.deducted_days = 0 then return null; end if;
  yr := coalesce(request.charge_year,yr);
  legacy := request.deducted_days_by_year = '{}'::jsonb;
  charge := coalesce((request.deducted_days_by_year->>yr::text)::integer, 0);
  if not legacy and charge = 0 then return null; end if;

  update public.annual_balance_years set remaining_days = remaining_days + 1, updated_at = now()
    where profile_id = p_profile and balance_year = yr returning * into balance;
  if not found then
    raise exception 'The Annual balance for % is unavailable. Review it before overriding this leave.', yr;
  end if;
  perform set_config('sport360.annual_action', 'approval', true);
  update public.employee_profiles set remaining_vacation_days = balance.remaining_days, updated_at = now()
    where id = p_profile and annual_balance_year = yr;
  perform set_config('sport360.annual_action', coalesce(prior_action, ''), true);

  update public.vacation_requests set deducted_days = deducted_days - 1,
    deducted_days_by_year = case when legacy then deducted_days_by_year
      else jsonb_set(deducted_days_by_year, array[yr::text], to_jsonb(charge - 1)) end
    where id = request.id returning * into request;
  return jsonb_build_object('request', to_jsonb(request), 'balance', to_jsonb(balance));
end;
$$;

create or replace function public.clear_low_day_work(p_profile uuid, p_date date)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  credit public.low_day_credits;
  current_shift public.schedule_overrides;
  restored public.schedule_overrides;
  request public.vacation_requests;
  balance public.annual_balance_years;
  snapshot jsonb;
  audit_detail jsonb;
  linked_request uuid;
  matching_requests uuid[];
  yr integer := extract(year from p_date);
  prior_action text := current_setting('sport360.annual_action', true);
  returned_balance jsonb;
begin
  if auth.uid() is null or public.is_claimed_user() is not true
    or public.current_user_can_manage_profile(p_profile) is not true
    or (public.current_role() <> 'admin' and p_date < (now() at time zone 'Africa/Cairo')::date) then
    raise exception 'You cannot clear this worked shift.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(360036);
  perform public.lock_profile_structure(p_profile);
  if public.current_user_can_manage_profile(p_profile) is not true then
    raise exception 'You cannot clear this worked shift.' using errcode = '42501';
  end if;
  select * into credit from public.low_day_credits
    where profile_id = p_profile and worked_date = p_date and holiday_batch_id is null for update;
  if not found then raise exception 'This worked-day credit is no longer available.'; end if;
  if credit.replacement_date is not null then
    if credit.replacement_date < (now() at time zone 'Africa/Cairo')::date then
      raise exception 'The replacement day has already been taken.';
    end if;
    raise exception 'Cancel the booked replacement in Team Alerts before clearing this shift.';
  end if;
  select * into current_shift from public.schedule_overrides where profile_id = p_profile and shift_date = p_date for update;
  if not found or current_shift.status_id is distinct from credit.worked_status_id
    or (credit.worked_override_id is not null and credit.worked_override_id <> current_shift.id) then
    raise exception 'The worked shift changed. Reload and check the current override.';
  end if;

  snapshot := credit.worked_override_before;
  linked_request := credit.annual_request_id;
  if credit.worked_override_id is null then
    -- Migration 038 logged the previous leave status and whether Annual was refunded.
    select a.detail into audit_detail from public.audit_log a
      where a.action = 'low_day.earned' and a.entity_id = p_profile::text
        and a.detail->>'credit_id' = credit.id::text order by a.created_at desc limit 1;
    if audit_detail->>'previous_status' in ('weekend', 'sick', 'vacation') then
      snapshot := jsonb_build_object('status_id', audit_detail->>'previous_status');
    end if;
    if audit_detail->>'annual_refund' = 'true' then
      select array_agg(id) into matching_requests from public.vacation_requests
        where profile_id = p_profile and status = 'approved' and p_date between start_date and end_date;
      if coalesce(cardinality(matching_requests), 0) <> 1 then
        raise exception 'This older Annual correction needs review because its original request cannot be identified.';
      end if;
      linked_request := matching_requests[1];
      snapshot := snapshot || jsonb_build_object('note', 'Vacation request ' || linked_request::text);
    end if;
  end if;

  if linked_request is not null then
    select * into request from public.vacation_requests
      where id = linked_request and profile_id = p_profile and status = 'approved'
        and p_date between start_date and end_date for update;
    if not found then raise exception 'The original Annual request is unavailable.'; end if;
    yr := coalesce(request.charge_year,yr);
    update public.annual_balance_years set remaining_days = remaining_days - 1, updated_at = now()
      where profile_id = p_profile and balance_year = yr returning * into balance;
    if not found then raise exception 'The Annual balance for % is unavailable to restore the leave.', yr; end if;
    perform set_config('sport360.annual_action', 'approval', true);
    update public.employee_profiles set remaining_vacation_days = balance.remaining_days, updated_at = now()
      where id = p_profile and annual_balance_year = yr;
    perform set_config('sport360.annual_action', coalesce(prior_action, ''), true);
    update public.vacation_requests set deducted_days = deducted_days + 1,
      deducted_days_by_year = case when deducted_days_by_year = '{}'::jsonb then deducted_days_by_year
        else jsonb_set(deducted_days_by_year, array[yr::text],
          to_jsonb(coalesce((deducted_days_by_year->>yr::text)::integer, 0) + 1)) end
      where id = linked_request returning * into request;
    returned_balance := jsonb_build_object('request', to_jsonb(request), 'balance', to_jsonb(balance));
  end if;

  if snapshot is null then
    delete from public.schedule_overrides where id = current_shift.id;
  else
    update public.schedule_overrides set status_id = snapshot->>'status_id',
      note = snapshot->>'note', holiday_override_batch_id = (snapshot->>'holiday_override_batch_id')::uuid,
      updated_at = now() where id = current_shift.id returning * into restored;
  end if;
  delete from public.low_day_credits where id = credit.id;
  insert into public.audit_log (actor_id, action, entity_type, entity_id, detail)
  values (auth.uid(), 'low_day.work_cleared', 'profile', p_profile::text,
    jsonb_build_object('credit_id', credit.id, 'worked_date', p_date, 'restored_shift', restored.status_id,
      'annual_recharged', linked_request is not null));
  return jsonb_build_object('override', to_jsonb(restored), 'refund', returned_balance);
end;
$$;

alter function public.holiday_applies(public.public_holidays,uuid) rename to holiday_applies_042;

create function public.holiday_applies(p_holiday public.public_holidays,p_profile uuid)
returns boolean language sql stable security definer set search_path=public as $$
 select public.holiday_applies_042(p_holiday,p_profile) and
 (p_holiday.batch_id is not null or p_holiday.eligible_countries is null
  or array['KSA','UAE','EGY']::text[]<@p_holiday.eligible_countries
  or exists(select 1 from public.employee_profiles where id=p_profile and based_in=any(p_holiday.eligible_countries)))
$$;

create function public.save_country_public_holiday(p_id uuid,p_date date,p_name text,p_department_ids uuid[],p_day_off boolean,p_delete boolean,p_countries text[])
returns jsonb language plpgsql security definer set search_path=public as $$
declare saved uuid;
begin
 if auth.uid() is null or public.current_role() is distinct from 'admin' then raise exception 'Only Admin can manage holidays.' using errcode='42501'; end if;
 if not p_delete and (p_countries is null or cardinality(p_countries)=0 or array_position(p_countries,null) is not null or not p_countries<@array['KSA','UAE','EGY']::text[]) then raise exception 'Choose eligible countries.'; end if;
 perform public.save_public_holiday(p_id,p_date,p_name,p_department_ids,p_day_off,p_delete);
 if not p_delete then
  select id into strict saved from public.public_holidays where holiday_date=p_date and batch_id is null;
  update public.public_holidays set eligible_countries=p_countries where id=saved;
 end if;
 return public.get_low_day_calendar();
end $$;

revoke all on function public.propagate_annual_carry(),public.guard_profile_country_and_carry(),public.guard_annual_charge_year(),
 public.get_low_day_calendar_042(),public.holiday_applies_042(public.public_holidays,uuid),public.holiday_applies(public.public_holidays,uuid)
 from public,anon,authenticated;
revoke all on function public.save_admin_profile_details(uuid,text,text,text,text,text,uuid[],text,integer,integer,uuid,integer,integer,integer,uuid,text,integer,integer),
 public.create_admin_profile_details(uuid,text,text,text,uuid[],text,integer,integer,uuid,text,integer),
 public.save_country_scheduler_holiday(uuid,text,jsonb,boolean,integer,uuid[],text[]),
 public.save_country_public_holiday(uuid,date,text,uuid[],boolean,boolean,text[]),public.get_low_day_calendar() from public,anon,authenticated;
grant execute on function public.save_admin_profile_details(uuid,text,text,text,text,text,uuid[],text,integer,integer,uuid,integer,integer,integer,uuid,text,integer,integer),
 public.create_admin_profile_details(uuid,text,text,text,uuid[],text,integer,integer,uuid,text,integer),
 public.save_country_scheduler_holiday(uuid,text,jsonb,boolean,integer,uuid[],text[]),
 public.save_country_public_holiday(uuid,date,text,uuid[],boolean,boolean,text[]),public.get_low_day_calendar() to authenticated;
notify pgrst,'reload schema';
commit;
