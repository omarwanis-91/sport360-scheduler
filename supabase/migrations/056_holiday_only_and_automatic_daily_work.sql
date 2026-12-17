-- Holiday-only planning and atomic specific-date changes with automatic Low Days.
begin;
create or replace function public.time_off_plan(p_request uuid,p_dates date[]) returns void language plpgsql security definer set search_path=public as $$
declare r public.time_off_requests; dt date; g public.holiday_day_grants; c public.low_day_credits; src text;
begin
 select * into strict r from public.time_off_requests where id=p_request;
 if cardinality(p_dates) not between 1 and 366 or array_position(p_dates,null) is not null or cardinality(p_dates)<>(select count(distinct d) from unnest(p_dates)d) then raise exception 'Choose 1–366 distinct working dates.';end if;
 foreach dt in array p_dates loop
  if not public.time_off_available(r.profile_id,dt,r.id) then raise exception '% is not an available working day.',dt;end if;
  g:=null;c:=null;src:=case when r.intent='special' then 'special' else 'annual' end;
  if r.intent in ('holiday','planned_holiday') then
   select grantrow.* into g from public.holiday_day_grants grantrow join public.holiday_announcements h on h.id=grantrow.holiday_id
   where h.removed_at is null and grantrow.profile_id=r.profile_id and grantrow.assigned_date is null and (r.holiday_id is null or h.id=r.holiday_id)
    and (r.intent='holiday' or dt=any(h.official_dates))
    and not exists(select 1 from public.time_off_days d where d.grant_id=grantrow.id and d.status in ('pending','approved'))
   order by grantrow.due_date,grantrow.id limit 1 for update of grantrow;
   if g.id is not null then src:=case when dt>g.due_date then 'late_holiday' else 'holiday' end;end if;
  end if;
  if r.intent='holiday' and g.id is null then raise exception 'No Holiday Days remain for these selections.';end if;
  if g.id is null and r.intent='low_day' then
   select credit.* into c from public.low_day_credits credit where credit.profile_id=r.profile_id and credit.reason<>'holiday_shortfall' and credit.holiday_grant_id is null and credit.replacement_date is null and dt>credit.worked_date and dt<=credit.due_date
   and not exists(select 1 from public.time_off_days d where d.credit_id=credit.id and d.status in ('pending','approved')) order by credit.due_date,credit.id limit 1 for update;
   if c.id is not null then src:='low_day';end if;
  end if;
  insert into public.time_off_days(request_id,profile_id,day,source,grant_id,credit_id) values(r.id,r.profile_id,dt,src,g.id,c.id);
 end loop;
end $$;

alter function public.get_time_off_workflow() rename to get_time_off_workflow_before_daily_work;
revoke all on function public.get_time_off_workflow_before_daily_work() from public,anon,authenticated;
create function public.get_time_off_workflow() returns jsonb language sql stable security definer set search_path=public as $$
 select public.get_time_off_workflow_before_daily_work()||jsonb_build_object('holidayOnly',true,'automaticDailyWork',true); $$;
revoke all on function public.get_time_off_workflow() from public,anon;
grant execute on function public.get_time_off_workflow() to authenticated;

create function public.save_daily_schedule_changes(p_changes jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
declare item jsonb;pid uuid;dt date;status text;before_status text;working boolean;clearing boolean;prior public.schedule_overrides;saved public.schedule_overrides;credit public.low_day_credits;holiday public.public_holidays;today date:=(now() at time zone 'Africa/Cairo')::date;count_saved integer:=0;
begin
 if auth.uid() is null or public.is_claimed_user() is not true or coalesce(public.current_role()::text,'') not in ('admin','lead') then raise exception 'Daily schedule access denied.' using errcode='42501';end if;
 if jsonb_typeof(p_changes) is distinct from 'array' or jsonb_array_length(p_changes) not between 1 and 1000 then raise exception 'Choose 1–1000 daily changes.';end if;
 if exists(select 1 from jsonb_array_elements(p_changes) x where nullif(x->>'profileId','') is null or nullif(x->>'date','') is null or not x ? 'expectedStatusId') then raise exception 'Reload the daily changes before saving.';end if;
 if (select count(*) from jsonb_array_elements(p_changes))<>(select count(distinct (x->>'profileId',x->>'date')) from jsonb_array_elements(p_changes)x) then raise exception 'Choose each person and date once.';end if;
 perform pg_advisory_xact_lock(360036);perform pg_advisory_xact_lock(360051);
 perform 1 from public.employee_profiles where id in(select (x->>'profileId')::uuid from jsonb_array_elements(p_changes)x) order by id for update;
 for item in select value from jsonb_array_elements(p_changes) order by value->>'profileId',value->>'date' loop
  pid:=(item->>'profileId')::uuid;dt:=(item->>'date')::date;status:=item->>'statusId';clearing:=coalesce((item->>'clear')::boolean,false);
  if not isfinite(dt) or public.time_off_manage(pid) is not true or public.current_role()<>'admin' and dt<today then raise exception 'This person or date is locked.' using errcode='42501';end if;
  if length(coalesce(item->>'note',''))>500 or not clearing and status not in ('morning','midday','night','weekend','sick','ground') then raise exception 'Choose a valid daily shift and note.';end if;
  working:=not clearing and exists(select 1 from public.shift_statuses where id=status and kind='working');
  if not clearing and not exists(select 1 from public.shift_statuses where id=status) then raise exception 'The daily shift is unavailable.';end if;
  prior:=null;credit:=null;holiday:=null;
  select * into prior from public.schedule_overrides where profile_id=pid and shift_date=dt for update;
  select * into credit from public.low_day_credits where profile_id=pid and worked_date=dt and holiday_batch_id is null for update;
  select * into holiday from public.public_holidays h where h.holiday_date=dt and h.day_off and public.holiday_applies(h,pid) and (prior.id is null or h.batch_id is not null and prior.holiday_override_batch_id is distinct from h.batch_id) limit 1;
  before_status:=case when holiday.id is not null and (prior.id is null or prior.status_id<>'low_day' and not exists(select 1 from public.shift_statuses where id=prior.status_id and kind='leave')) and credit.id is null then 'public_holiday' else coalesce(prior.status_id,public.rotation_status_on(pid,dt),'empty') end;
  if before_status is distinct from item->>'expectedStatusId' then raise exception 'This shift changed. Reload before saving.';end if;
  if credit.id is not null then
   if credit.annual_request_id is not null and not clearing then raise exception 'Clear the worked Annual date before changing it.';end if;
   if working then
    if prior.id is null or prior.status_id is distinct from credit.worked_status_id then raise exception 'The worked shift changed. Reload before saving.';end if;
    update public.low_day_credits set worked_status_id=status where id=credit.id;
    update public.schedule_overrides set status_id=status,note=coalesce(item->>'note',''),updated_at=now() where id=prior.id;
   else
    if credit.replacement_date is not null or exists(select 1 from public.time_off_days d where d.credit_id=credit.id and d.status='pending') then raise exception 'Cancel the booked or pending replacement before changing this worked shift.';end if;
    perform public.clear_low_day_work(pid,dt);
    if not clearing then
     insert into public.schedule_overrides(profile_id,shift_date,status_id,note,created_by) values(pid,dt,status,coalesce(item->>'note',''),auth.uid()) on conflict(profile_id,shift_date) do update set status_id=excluded.status_id,note=excluded.note,updated_at=now();
    end if;
   end if;
  elsif working and before_status='weekend' then
   if exists(select 1 from public.time_off_days d where d.profile_id=pid and d.day=dt and d.status in ('approved','worked')) then raise exception 'Review the protected request before changing this date.';end if;
   insert into public.schedule_overrides(profile_id,shift_date,status_id,note,created_by) values(pid,dt,status,coalesce(item->>'note',''),auth.uid()) on conflict(profile_id,shift_date) do update set status_id=excluded.status_id,note=excluded.note,updated_at=now() returning * into saved;
   insert into public.low_day_credits(profile_id,worked_date,worked_status_id,reason,confirmed_by,expiry_days,worked_override_before,worked_override_id)
    values(pid,dt,status,'day_off',auth.uid(),(select expiry_days from public.low_day_settings),case when prior.id is not null then to_jsonb(prior) end,saved.id);
  elsif working and before_status='public_holiday' and dt>today and not exists(select 1 from public.holiday_day_grants g where g.profile_id=pid and g.assigned_date=dt) then
   insert into public.schedule_overrides(profile_id,shift_date,status_id,note,holiday_override_batch_id,created_by) values(pid,dt,status,coalesce(item->>'note',''),holiday.batch_id,auth.uid()) on conflict(profile_id,shift_date) do update set status_id=excluded.status_id,note=excluded.note,holiday_override_batch_id=excluded.holiday_override_batch_id,updated_at=now();
  elsif working and before_status in ('public_holiday','vacation','sick') then
   perform public.confirm_low_day_work(pid,dt,status,item->>'note');
  elsif clearing then
   delete from public.schedule_overrides where profile_id=pid and shift_date=dt;
  else
   insert into public.schedule_overrides(profile_id,shift_date,status_id,note,created_by) values(pid,dt,status,coalesce(item->>'note',''),auth.uid()) on conflict(profile_id,shift_date) do update set status_id=excluded.status_id,note=excluded.note,updated_at=now();
  end if;
  insert into public.audit_log(actor_id,action,entity_type,entity_id,detail) values(auth.uid(),'schedule.daily_saved','profile',pid,jsonb_build_object('date',dt,'before',before_status,'status',status,'clear',clearing,'automaticLowDay',working and before_status='weekend'));
  count_saved:=count_saved+1;
 end loop;
 return jsonb_build_object('saved',count_saved);
end $$;
revoke all on function public.save_daily_schedule_changes(jsonb) from public,anon;
grant execute on function public.save_daily_schedule_changes(jsonb) to authenticated;
-- Strictly-below interpretation is client-side; retain legacy column/API names and values.
comment on column public.department_shift_staffing.danger_at_or_below is 'Legacy key retained. A Danger alert applies only when the working count is strictly below this value.';
notify pgrst,'reload schema';
commit;
