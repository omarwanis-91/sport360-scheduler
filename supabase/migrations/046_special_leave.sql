-- Special Leave uses per-occasion allowances, independent of Annual and Sick.
begin;

insert into public.shift_statuses(id,label,kind,color,sort_order) values
  ('special_marriage','Marriage Leave','leave','#b391c6',110),
  ('special_maternity','Maternity Leave','leave','#c190aa',111),
  ('special_paternity','Paternity Leave','leave','#87a3c3',112);

create table public.special_leave_policies (
  type_id text not null check(type_id in ('marriage','maternity','paternity')),
  country text not null check(country in ('EGY','UAE','KSA')),
  allowance_days integer check(allowance_days between 1 and 3650),
  counting_method text check(counting_method in ('calendar','working')),
  updated_at timestamptz not null default now(),
  primary key(type_id,country),
  check((allowance_days is null)=(counting_method is null))
);
insert into public.special_leave_policies(type_id,country)
select t,c from unnest(array['marriage','maternity','paternity']) t
cross join unnest(array['EGY','UAE','KSA']) c;

create table public.special_leave_occasions (
  id uuid primary key default gen_random_uuid(),
  profile_id uuid not null references public.employee_profiles(id) on delete cascade,
  type_id text not null check(type_id in ('marriage','maternity','paternity')),
  occasion_date date not null,
  country text not null check(country in ('EGY','UAE','KSA')),
  allowance_days integer not null check(allowance_days between 1 and 3650),
  counting_method text not null check(counting_method in ('calendar','working')),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique(profile_id,type_id,occasion_date)
);
create table public.special_leave_requests (
  id uuid primary key default gen_random_uuid(),
  occasion_id uuid not null references public.special_leave_occasions(id) on delete cascade,
  start_date date not null,
  end_date date not null check(end_date>=start_date and end_date-start_date<366),
  note text not null default '' check(length(note)<=500),
  status text not null default 'pending' check(status in ('pending','approved','rejected','cancelled')),
  requested_days integer not null check(requested_days>0),
  charged_days integer not null default 0 check(charged_days>=0),
  requested_by uuid references auth.users(id) on delete set null,
  requested_at timestamptz not null default now(),
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz
);
create table public.special_leave_request_days (
  request_id uuid not null references public.special_leave_requests(id) on delete cascade,
  profile_id uuid not null references public.employee_profiles(id) on delete cascade,
  shift_date date not null,
  override_id uuid not null,
  prior_override jsonb,
  active boolean not null default true,
  primary key(request_id,shift_date)
);
create index special_leave_requests_by_occasion on public.special_leave_requests(occasion_id,status);
create unique index special_leave_one_active_day
  on public.special_leave_request_days(profile_id,shift_date) where active;

alter table public.special_leave_policies enable row level security;
alter table public.special_leave_occasions enable row level security;
alter table public.special_leave_requests enable row level security;
alter table public.special_leave_request_days enable row level security;
revoke all on public.special_leave_policies,public.special_leave_occasions,
  public.special_leave_requests,public.special_leave_request_days from public,anon,authenticated;

create function public.special_leave_can_request(p_profile uuid)
returns boolean language sql stable security definer set search_path=public as $$
  select auth.uid() is not null and public.is_claimed_user() and
    (p_profile=public.current_profile_id() or public.current_user_can_manage_profile(p_profile));
$$;

create function public.special_leave_dates(p_profile uuid,p_start date,p_end date,p_counting text)
returns table(shift_date date) language plpgsql stable security definer set search_path=public as $$
begin
  if p_start is null or p_end is null or p_end<p_start or p_end-p_start>=366 then
    raise exception 'Choose a valid range of at most 366 calendar days.';
  end if;
  if p_counting not in ('calendar','working') or p_counting is null then raise exception 'Choose a counting rule.'; end if;
  if exists (
    select 1 from public.schedule_overrides o join public.shift_statuses s on s.id=o.status_id
    where o.profile_id=p_profile and o.shift_date between p_start and p_end
      and (s.kind='leave' or o.status_id='low_day')
  ) or exists (
    select 1 from public.low_day_credits c where c.profile_id=p_profile
      and c.worked_date between p_start and p_end and c.holiday_batch_id is null
  ) then raise exception 'This range overlaps leave, a replacement day or confirmed work. Choose a different range.'; end if;
  return query select d.day::date from generate_series(p_start::timestamp,p_end::timestamp,interval '1 day') d(day)
    left join public.schedule_overrides o on o.profile_id=p_profile and o.shift_date=d.day::date
    left join public.shift_statuses s on s.id=coalesce(o.status_id,public.rotation_status_on(p_profile,d.day::date))
    where p_counting='calendar' or (s.kind='working' and not exists (
      select 1 from public.public_holidays h where h.holiday_date=d.day::date and h.day_off
        and public.holiday_applies(h,p_profile)
        and (o.id is null or (h.batch_id is not null and o.holiday_override_batch_id is distinct from h.batch_id))
    ));
end $$;

create function public.get_special_leave()
returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if auth.uid() is null or public.is_claimed_user() is not true then raise exception 'Profile access required.' using errcode='42501'; end if;
  return jsonb_build_object('enabled',true,
    'policies',(select jsonb_agg(jsonb_build_object('typeId',type_id,'country',country,'allowanceDays',allowance_days,'countingMethod',counting_method)) from public.special_leave_policies),
    'occasions',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'profileId',o.profile_id,'typeId',o.type_id,
      'occasionDate',o.occasion_date,'country',o.country,'allowanceDays',o.allowance_days,'countingMethod',o.counting_method,
      'usedDays',(select coalesce(sum(r.charged_days),0) from public.special_leave_requests r where r.occasion_id=o.id and r.status='approved')))
      from public.special_leave_occasions o where public.special_leave_can_request(o.profile_id)),'[]'::jsonb),
    'requests',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'occasionId',r.occasion_id,'profileId',o.profile_id,
      'startDate',r.start_date,'endDate',r.end_date,'note',r.note,'status',r.status,'requestedDays',r.requested_days,
      'chargedDays',r.charged_days,'requestedAt',r.requested_at,'decidedAt',r.decided_at,
      'chargedDates',coalesce((select jsonb_agg(d.shift_date order by d.shift_date) from public.special_leave_request_days d where d.request_id=r.id),'[]'::jsonb)) order by r.requested_at desc)
      from public.special_leave_requests r join public.special_leave_occasions o on o.id=r.occasion_id
      where public.special_leave_can_request(o.profile_id)),'[]'::jsonb));
end $$;

create function public.special_leave_result(p_request uuid)
returns jsonb language sql stable security definer set search_path=public as $$
  select jsonb_build_object('requestId',r.id,'profileId',o.profile_id,'specialLeave',public.get_special_leave(),
    'overrides',coalesce((select jsonb_agg(to_jsonb(s)) from public.schedule_overrides s where s.profile_id=o.profile_id),'[]'::jsonb))
  from public.special_leave_requests r join public.special_leave_occasions o on o.id=r.occasion_id where r.id=p_request;
$$;

create function public.save_special_leave_policy(p_type text,p_country text,p_days integer,p_counting text)
returns jsonb language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null or public.is_claimed_user() is not true or public.current_role() is distinct from 'admin' then
    raise exception 'Only Admin can configure Special Leave.' using errcode='42501';
  end if;
  if not exists(select 1 from public.special_leave_policies where type_id=p_type and country=p_country) then raise exception 'Choose a valid leave type and country.'; end if;
  update public.special_leave_policies set allowance_days=p_days,counting_method=p_counting,updated_at=now()
    where type_id=p_type and country=p_country;
  insert into public.audit_log(actor_id,action,entity_type,entity_id,detail)
    values(auth.uid(),'special_leave.policy_updated','special_leave_policy',p_type||'/'||p_country,
      jsonb_build_object('days',p_days,'counting',p_counting));
  return public.get_special_leave();
end $$;

create function public.submit_special_leave_request(p_profile uuid,p_type text,p_occasion date,p_start date,p_end date,p_note text default '')
returns jsonb language plpgsql security definer set search_path=public as $$
declare o public.special_leave_occasions; policy public.special_leave_policies; r public.special_leave_requests;
  profile_country text; days integer; used integer;
begin
  if public.special_leave_can_request(p_profile) is not true then raise exception 'You can only request for yourself or your managed teams.' using errcode='42501'; end if;
  perform public.lock_profile_structure(p_profile);
  if public.special_leave_can_request(p_profile) is not true then raise exception 'Profile access denied.' using errcode='42501'; end if;
  if p_occasion is null or p_type not in ('marriage','maternity','paternity') or p_type is null then raise exception 'Choose a leave type and occasion date.'; end if;
  select * into o from public.special_leave_occasions where profile_id=p_profile and type_id=p_type and occasion_date=p_occasion for update;
  if not found then
    select based_in into profile_country from public.employee_profiles where id=p_profile;
    if profile_country is null then raise exception 'Admin must set Based in on this profile first.'; end if;
    select * into policy from public.special_leave_policies p where p.type_id=p_type and p.country=profile_country;
    if policy.allowance_days is null then raise exception 'Admin must configure this leave type for the person''s country first.'; end if;
    insert into public.special_leave_occasions(profile_id,type_id,occasion_date,country,allowance_days,counting_method,created_by)
      values(p_profile,p_type,p_occasion,profile_country,policy.allowance_days,policy.counting_method,auth.uid()) returning * into o;
  end if;
  select count(*) into days from public.special_leave_dates(p_profile,p_start,p_end,o.counting_method);
  if days=0 then raise exception 'There are no eligible scheduled working days in this range.'; end if;
  select coalesce(sum(charged_days),0) into used from public.special_leave_requests where occasion_id=o.id and status='approved';
  if days+used>o.allowance_days then raise exception 'This occasion has % Special Leave days remaining.',o.allowance_days-used; end if;
  if exists(select 1 from public.special_leave_requests q join public.special_leave_occasions c on c.id=q.occasion_id
    where c.profile_id=p_profile and q.status='pending' and q.start_date<=p_end and q.end_date>=p_start) then
    raise exception 'Another pending Special Leave request overlaps these dates.';
  end if;
  insert into public.special_leave_requests(occasion_id,start_date,end_date,note,requested_days,requested_by)
    values(o.id,p_start,p_end,trim(coalesce(p_note,'')),days,auth.uid()) returning * into r;
  insert into public.audit_log(actor_id,action,entity_type,entity_id,detail)
    values(auth.uid(),'special_leave.requested','special_leave_request',r.id::text,jsonb_build_object('profile_id',p_profile,'type',p_type,'days',days));
  return public.special_leave_result(r.id);
end $$;

create function public.decide_special_leave_request(p_request uuid,p_decision text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare r public.special_leave_requests; o public.special_leave_occasions; days date[]; day date;
  used integer; prior public.schedule_overrides; saved public.schedule_overrides; entry public.special_leave_request_days;
  managed boolean; leave_status text; booking_note text; prior_context text;
begin
  if auth.uid() is null or public.is_claimed_user() is not true then raise exception 'Profile access required.' using errcode='42501'; end if;
  select c.* into o from public.special_leave_occasions c join public.special_leave_requests q on q.occasion_id=c.id where q.id=p_request;
  if not found or public.special_leave_can_request(o.profile_id) is not true then raise exception 'Request access denied.' using errcode='42501'; end if;
  perform public.lock_profile_structure(o.profile_id);
  if public.special_leave_can_request(o.profile_id) is not true then raise exception 'Request access denied.' using errcode='42501'; end if;
  select * into o from public.special_leave_occasions where id=o.id for update;
  select * into r from public.special_leave_requests where id=p_request for update;
  managed:=coalesce(public.current_user_can_manage_profile(o.profile_id),false);
  if p_decision not in ('approved','rejected','cancelled') or p_decision is null then raise exception 'Choose a valid decision.'; end if;
  if p_decision in ('approved','rejected') and (not managed or r.status<>'pending') then raise exception 'Only a manager can decide a pending request.' using errcode='42501'; end if;
  if p_decision='cancelled' and (r.status not in ('pending','approved') or (r.status='approved' and not managed)) then raise exception 'Only a manager can cancel approved Special Leave.' using errcode='42501'; end if;
  if (p_decision='approved' or r.status='approved') and public.current_role()<>'admin'
    and r.start_date<(now() at time zone 'Africa/Cairo')::date then raise exception 'Only Admin can change past Special Leave.'; end if;
  leave_status:='special_'||o.type_id; booking_note:='Special leave request '||r.id::text;
  prior_context:=current_setting('app.special_leave_mutation',true);
  perform set_config('app.special_leave_mutation','on',true);
  if p_decision='approved' then
    select array_agg(shift_date order by shift_date) into days from public.special_leave_dates(o.profile_id,r.start_date,r.end_date,o.counting_method);
    if coalesce(cardinality(days),0)=0 then raise exception 'There are no eligible scheduled working days in this range.'; end if;
    select coalesce(sum(charged_days),0) into used from public.special_leave_requests where occasion_id=o.id and status='approved';
    if used+cardinality(days)>o.allowance_days then raise exception 'This occasion has % Special Leave days remaining.',o.allowance_days-used; end if;
    foreach day in array days loop
      select * into prior from public.schedule_overrides where profile_id=o.profile_id and shift_date=day for update;
      -- Daily REST edits may not take the profile lock. Recheck after locking each existing row;
      -- a concurrent insert into an empty date instead fails the unique profile/date constraint.
      if not exists(select 1 from public.special_leave_dates(o.profile_id,day,day,o.counting_method)) then
        raise exception 'The schedule changed. Reload and review the eligible dates before approving.';
      end if;
      if prior.id is null then
        insert into public.schedule_overrides(profile_id,shift_date,status_id,note,created_by)
          values(o.profile_id,day,leave_status,booking_note,auth.uid()) returning * into saved;
      else
        update public.schedule_overrides s set status_id=leave_status,note=booking_note,updated_at=now()
          where s.id=prior.id returning * into saved;
      end if;
      insert into public.special_leave_request_days(request_id,profile_id,shift_date,override_id,prior_override)
        values(r.id,o.profile_id,day,saved.id,case when prior.id is null then null else to_jsonb(prior) end);
    end loop;
  elsif p_decision='cancelled' and r.status='approved' then
    for entry in select * from public.special_leave_request_days where request_id=r.id and active order by shift_date loop
      select * into saved from public.schedule_overrides where id=entry.override_id for update;
      if saved.id is null or saved.status_id<>leave_status or saved.note is distinct from booking_note then raise exception 'A scheduled leave day changed. Reload and review before cancelling.'; end if;
      if entry.prior_override is null then delete from public.schedule_overrides where id=saved.id;
      else update public.schedule_overrides set status_id=entry.prior_override->>'status_id',note=entry.prior_override->>'note',
        holiday_override_batch_id=(entry.prior_override->>'holiday_override_batch_id')::uuid,updated_at=now() where id=saved.id; end if;
    end loop;
    update public.special_leave_request_days set active=false where request_id=r.id;
  end if;
  perform set_config('app.special_leave_mutation',coalesce(prior_context,''),true);
  update public.special_leave_requests set status=p_decision,decided_by=auth.uid(),decided_at=now(),
    charged_days=case when p_decision='approved' then cardinality(days) else charged_days end where id=r.id;
  insert into public.audit_log(actor_id,action,entity_type,entity_id,detail)
    values(auth.uid(),'special_leave.'||p_decision,'special_leave_request',r.id::text,
      jsonb_build_object('profile_id',o.profile_id,'type',o.type_id,'days',case when p_decision='approved' then cardinality(days) else r.charged_days end));
  return public.special_leave_result(r.id);
end $$;

create function public.guard_special_leave_override()
returns trigger language plpgsql set search_path=public as $$
begin
  -- Preserve the existing Admin profile-delete cascade; an ordinary shift delete still has a parent.
  if tg_op='DELETE' and not exists(select 1 from public.employee_profiles where id=old.profile_id) then return old; end if;
  if (current_user<>'postgres' or current_setting('app.special_leave_mutation',true) is distinct from 'on') and (
    (tg_op<>'INSERT' and old.status_id in ('special_marriage','special_maternity','special_paternity')) or
    (tg_op<>'DELETE' and new.status_id in ('special_marriage','special_maternity','special_paternity'))
  ) then raise exception 'Manage this date through Requests → Special Leave.'; end if;
  if tg_op='DELETE' then return old; else return new; end if;
end $$;
create trigger guard_special_leave_override before insert or update or delete on public.schedule_overrides
for each row execute function public.guard_special_leave_override();

create function public.guard_special_leave_status()
returns trigger language plpgsql set search_path=public as $$
begin
  if old.id in ('special_marriage','special_maternity','special_paternity') and
    (tg_op='DELETE' or new.id is distinct from old.id or new.kind<>'leave') then
    raise exception 'Special Leave statuses must remain reserved leave types.';
  end if;
  if tg_op='DELETE' then return old; else return new; end if;
end $$;
create trigger guard_special_leave_status before update or delete on public.shift_statuses
for each row execute function public.guard_special_leave_status();

revoke all on function public.special_leave_can_request(uuid),public.special_leave_dates(uuid,date,date,text),
  public.special_leave_result(uuid),public.guard_special_leave_override(),public.guard_special_leave_status(),public.get_special_leave(),
  public.save_special_leave_policy(text,text,integer,text),public.submit_special_leave_request(uuid,text,date,date,date,text),
  public.decide_special_leave_request(uuid,text) from public,anon,authenticated;
grant execute on function public.get_special_leave(),public.save_special_leave_policy(text,text,integer,text),
  public.submit_special_leave_request(uuid,text,date,date,date,text),public.decide_special_leave_request(uuid,text) to authenticated;

commit;
