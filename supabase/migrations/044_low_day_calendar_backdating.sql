-- Allow recording an eligible replacement date in the past, within the original credit window.
-- Existing taken bookings stay immutable; authorization, locking and eligibility guards are retained.
begin;

create or replace function public.book_low_day(p_credit uuid, p_date date)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  today date := (now() at time zone 'Africa/Cairo')::date;
  credit public.low_day_credits;
  prior_date date;
  previous public.schedule_overrides;
  restored public.schedule_overrides;
  saved public.schedule_overrides;
  previous_snapshot jsonb;
  scheduled_status text;
  booking_note text;
begin
  if auth.uid() is null or public.is_claimed_user() is not true then
    raise exception 'Profile access required.' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(360036);
  select * into credit from public.low_day_credits where id = p_credit;
  if not found or public.current_user_can_manage_profile(credit.profile_id) is not true then
    raise exception 'You can only book replacement days for people on your teams.' using errcode = '42501';
  end if;
  perform public.lock_profile_structure(credit.profile_id);
  select * into credit from public.low_day_credits where id = p_credit for update;
  if not found or public.current_user_can_manage_profile(credit.profile_id) is not true then
    raise exception 'Profile access denied.' using errcode = '42501';
  end if;
  booking_note := case when credit.holiday_batch_id is null then 'Worked ' || credit.worked_date
    else 'Holiday credit: ' || credit.holiday_name end;
  prior_date := credit.replacement_date;
  if prior_date < today then raise exception 'This replacement day has already been taken.'; end if;
  if p_date is null and prior_date is null then raise exception 'This credit has no booking.'; end if;
  if p_date is not null and (p_date <= credit.worked_date or p_date > credit.due_date) then
    raise exception 'Choose a working day after the worked date and by %.', credit.due_date;
  end if;
  if p_date is not null and p_date = prior_date then
    select * into saved from public.schedule_overrides where profile_id = credit.profile_id and shift_date = p_date;
    return jsonb_build_object('credit', to_jsonb(credit) - array['prior_override','worked_override_before','annual_request_id','worked_override_id'], 'override', to_jsonb(saved));
  end if;

  if prior_date is not null then
    if credit.prior_override is null then
      delete from public.schedule_overrides where profile_id = credit.profile_id and shift_date = prior_date and status_id = 'low_day';
    else
      update public.schedule_overrides set status_id = credit.prior_override->>'status_id',
        note = credit.prior_override->>'note', updated_at = now()
      where profile_id = credit.profile_id and shift_date = prior_date and status_id = 'low_day'
      returning * into restored;
    end if;
    if not found then raise exception 'The existing booking changed. Reload and review it.'; end if;
  end if;

  if p_date is not null then
    if exists (select 1 from public.public_holidays h where h.holiday_date = p_date
      and public.holiday_applies(h, credit.profile_id)) then
      raise exception 'Choose a regular working day outside public holidays.';
    end if;
    select * into previous from public.schedule_overrides
      where profile_id = credit.profile_id and shift_date = p_date for update;
    scheduled_status := coalesce(previous.status_id, public.rotation_status_on(credit.profile_id, p_date), '');
    if scheduled_status not in ('morning', 'midday', 'night')
      or not exists (select 1 from public.shift_statuses where id = scheduled_status and kind = 'working')
      or exists (
         select 1 from public.low_day_credits c where c.profile_id = credit.profile_id and c.worked_date = p_date and c.holiday_batch_id is null
       ) then
      raise exception 'Choose a scheduled working day without leave, field work, or another Low Days entry.';
    end if;

    if previous.id is null then
      insert into public.schedule_overrides (profile_id, shift_date, status_id, note, created_by)
      values (credit.profile_id, p_date, 'low_day', booking_note, auth.uid()) returning * into saved;
    else
      previous_snapshot := to_jsonb(previous);
      update public.schedule_overrides set status_id = 'low_day', note = booking_note, updated_at = now()
      where id = previous.id returning * into saved;
    end if;
  end if;
  update public.low_day_credits set replacement_date = p_date, prior_override = previous_snapshot
    where id = p_credit returning * into credit;
  insert into public.audit_log (actor_id, action, entity_type, entity_id, detail)
  values (auth.uid(), case when p_date is null then 'low_day.booking_cancelled' else 'low_day.booked' end,
    'profile', credit.profile_id::text, jsonb_build_object('credit_id', p_credit, 'previous_date', prior_date, 'replacement_date', p_date));
  return jsonb_build_object('credit', to_jsonb(credit) - array['prior_override','worked_override_before','annual_request_id','worked_override_id'], 'override', to_jsonb(saved),
    'previousDate', prior_date, 'restoredOverride', to_jsonb(restored));
end;
$$;

revoke all on function public.book_low_day(uuid,date) from public,anon;
grant execute on function public.book_low_day(uuid,date) to authenticated;

commit;
