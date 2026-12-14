-- Holiday drafts commit atomically; removed declarations retain request/history identities.
begin;
alter table public.holiday_announcements add column removed_at timestamptz;
alter function public.get_time_off_workflow() rename to get_time_off_workflow_before_holiday_lifecycle;
revoke all on function public.get_time_off_workflow_before_holiday_lifecycle() from public,anon,authenticated;
create function public.get_time_off_workflow() returns jsonb language plpgsql stable security definer set search_path=public as $$
declare result jsonb;begin
 result:=public.get_time_off_workflow_before_holiday_lifecycle();
 result:=jsonb_set(result,'{announcements}',coalesce((select jsonb_agg(item||jsonb_build_object('removedAt',h.removed_at)) from jsonb_array_elements(result->'announcements') item join public.holiday_announcements h on h.id=(item->>'id')::uuid),'[]'::jsonb));
 result:=jsonb_set(result,'{grants}',coalesce((select jsonb_agg(item) from jsonb_array_elements(result->'grants') item join public.holiday_announcements h on h.id=(item->>'holidayId')::uuid where h.removed_at is null),'[]'::jsonb));
 return result||'{"holidayLifecycle":true}'::jsonb;
end $$;
revoke all on function public.get_time_off_workflow() from public,anon;
grant execute on function public.get_time_off_workflow() to authenticated;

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
    and (dt=any(h.official_dates) or r.intent='holiday' and dt>(select max(x) from unnest(h.official_dates)x))
    and not exists(select 1 from public.time_off_days d where d.grant_id=grantrow.id and d.status in ('pending','approved'))
   order by grantrow.due_date,grantrow.id limit 1 for update of grantrow;
   if g.id is not null then src:=case when dt>g.due_date then 'late_holiday' else 'holiday' end;end if;
  end if;
  if g.id is null and r.intent in ('holiday','low_day') then
   select credit.* into c from public.low_day_credits credit where credit.profile_id=r.profile_id and credit.reason<>'holiday_shortfall' and credit.holiday_grant_id is null and credit.replacement_date is null and dt>credit.worked_date and dt<=credit.due_date
   and not exists(select 1 from public.time_off_days d where d.credit_id=credit.id and d.status in ('pending','approved')) order by credit.due_date,credit.id limit 1 for update;
   if c.id is not null then src:='low_day';end if;
  end if;
  insert into public.time_off_days(request_id,profile_id,day,source,grant_id,credit_id) values(r.id,r.profile_id,dt,src,g.id,c.id);
 end loop;
end $$;

create function public.remove_time_off_holiday(p_holiday uuid) returns void language plpgsql security definer set search_path=public as $$
declare h public.holiday_announcements;d public.time_off_days;g public.holiday_day_grants;rid uuid;approved boolean;today date:=(now() at time zone 'Africa/Cairo')::date;
begin
 if auth.uid() is null or public.is_claimed_user() is not true or public.current_role() is distinct from 'admin' then raise exception 'Only Admin removes public holidays.' using errcode='42501';end if;
 perform pg_advisory_xact_lock(360036);perform pg_advisory_xact_lock(360051);
 select * into h from public.holiday_announcements where id=p_holiday for update;
 if h.id is null or h.removed_at is not null then raise exception 'This holiday is already unavailable.';end if;
 perform 1 from public.employee_profiles where id in(select profile_id from public.holiday_day_grants where holiday_id=h.id) order by id for update;
 perform 1 from public.holiday_day_grants where holiday_id=h.id order by id for update;
 if exists(select 1 from public.holiday_day_grants where holiday_id=h.id and (worked_date is not null or assigned_date<today)) or exists(select 1 from public.time_off_days dayrow join public.holiday_day_grants grantrow on grantrow.id=dayrow.grant_id where grantrow.holiday_id=h.id and (dayrow.status='worked' or dayrow.status='approved' and dayrow.day<today)) then raise exception 'Taken or worked holiday days stay in history. Return unused bookings first.';end if;
 for d in select dayrow.* from public.time_off_days dayrow join public.holiday_day_grants grantrow on grantrow.id=dayrow.grant_id where grantrow.holiday_id=h.id and dayrow.status in ('pending','approved') order by dayrow.profile_id,dayrow.day for update of dayrow loop
  approved:=d.status='approved';perform public.time_off_release_day(d.id);
  if d.previous_source='annual' then
   update public.time_off_days set source='annual',previous_source=null,grant_id=null,status='pending' where id=d.id;
   if approved then perform public.time_off_apply_day(d.id);end if;
  end if;
  update public.time_off_requests r set status=case when exists(select 1 from public.time_off_days where request_id=r.id and status='pending') then 'pending' when exists(select 1 from public.time_off_days where request_id=r.id and status in ('approved','worked')) then 'approved' else 'cancelled' end where r.id=d.request_id;
  insert into public.time_off_events(profile_id,request_id,message) values(d.profile_id,d.request_id,h.name||' removed. Unused Holiday Days returned; planned holiday leave uses its original Annual year.');
 end loop;
 for g in select * from public.holiday_day_grants where holiday_id=h.id and assigned_date is not null order by id loop perform public.time_off_assign_grant(g.id,null);end loop;
 update public.holiday_announcements set removed_at=now() where id=h.id;
 insert into public.audit_log(actor_id,action,entity_type,entity_id,detail) values(auth.uid(),'holiday.removed','holiday',h.id,jsonb_build_object('message',h.name||' removed; unused entitlement revoked and history retained'));
end $$;
revoke all on function public.remove_time_off_holiday(uuid) from public,anon,authenticated;

-- A revoked migrated entitlement cannot be booked through a legacy API.
create function public.guard_removed_holiday_credit() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.replacement_date is not null and exists(select 1 from public.holiday_day_grants g join public.holiday_announcements h on h.id=g.holiday_id where g.id=new.holiday_grant_id and h.removed_at is not null) then raise exception 'This holiday was removed.';end if;
 return new;
end $$;
create trigger guard_removed_holiday_credit before insert or update on public.low_day_credits for each row execute function public.guard_removed_holiday_credit();
revoke all on function public.guard_removed_holiday_credit() from public,anon,authenticated;

alter function public.time_off_command(text,jsonb) rename to time_off_command_before_holiday_lifecycle;
revoke all on function public.time_off_command_before_holiday_lifecycle(text,jsonb) from public,anon,authenticated;
create function public.time_off_command(p_action text,p_input jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
declare result jsonb;hid uuid;batch jsonb;batches jsonb:='[]';begin
 if auth.uid() is null or public.is_claimed_user() is not true then raise exception 'Profile access required.' using errcode='42501';end if;
 perform pg_advisory_xact_lock(360036);perform pg_advisory_xact_lock(360051);
 if p_action='remove_holiday' then
  perform public.remove_time_off_holiday((p_input->>'holidayId')::uuid);
  return jsonb_build_object('workflow',public.get_time_off_workflow());
 elsif p_action='create_holiday' then
  if public.current_role() is distinct from 'admin' then raise exception 'Only Admin declares public holidays.' using errcode='42501';end if;
  if jsonb_typeof(coalesce(p_input->'batches','[]'::jsonb)) is distinct from 'array' or jsonb_array_length(coalesce(p_input->'batches','[]'::jsonb))>1000 then raise exception 'Choose valid allocations.';end if;
  result:=public.time_off_command_before_holiday_lifecycle('announce',p_input);hid:=(result->>'holidayId')::uuid;
  for batch in select value from jsonb_array_elements(coalesce(p_input->'batches','[]'::jsonb)) loop batches:=batches||jsonb_build_array(batch||jsonb_build_object('holidayId',hid,'intent','holiday'));end loop;
  if jsonb_array_length(batches)>0 then perform public.time_off_command_before_holiday_lifecycle('allocate',jsonb_build_object('batches',batches));end if;
  return jsonb_build_object('holidayId',hid,'workflow',public.get_time_off_workflow());
 end if;
 if p_action='submit' and exists(select 1 from public.holiday_announcements where id=nullif(p_input->>'holidayId','')::uuid and removed_at is not null) then raise exception 'This holiday was removed.';end if;
 return public.time_off_command_before_holiday_lifecycle(p_action,p_input);
end $$;
revoke all on function public.time_off_command(text,jsonb) from public,anon;
grant execute on function public.time_off_command(text,jsonb) to authenticated;
commit;
