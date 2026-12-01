-- Special Leave is agreed individually. Retain 046 history without quotas or occasion setup.
begin;

create table public.special_leave_types (
  id text primary key,
  label text not null check(label=trim(label) and length(label) between 1 and 80),
  status_id text not null unique references public.shift_statuses(id),
  active boolean not null default true,
  created_at timestamptz not null default now(),
  removed_at timestamptz
);
create unique index special_leave_active_name on public.special_leave_types(lower(label)) where active;
insert into public.special_leave_types(id,label,status_id) values
  ('marriage','Marriage','special_marriage'),('maternity','Maternity','special_maternity'),('paternity','Paternity','special_paternity');
alter table public.special_leave_types enable row level security;
revoke all on public.special_leave_types from public,anon,authenticated;

alter table public.special_leave_requests
  alter column occasion_id drop not null,
  add column profile_id uuid references public.employee_profiles(id) on delete cascade,
  add column type_id text references public.special_leave_types(id),
  add column type_label text,
  add column status_id text references public.shift_statuses(id);
update public.special_leave_requests r set profile_id=o.profile_id,type_id=o.type_id,type_label=t.label,status_id=t.status_id
from public.special_leave_occasions o join public.special_leave_types t on t.id=o.type_id where o.id=r.occasion_id;
alter table public.special_leave_requests alter column profile_id set not null,alter column type_id set not null,
  alter column type_label set not null,alter column status_id set not null;
-- Remove the old request-length constraint; dates describe the individual agreement.
do $$ declare c record; begin
  for c in select conname from pg_constraint where conrelid='public.special_leave_requests'::regclass
    and contype='c' and pg_get_constraintdef(oid) like '%end_date%' loop
    execute format('alter table public.special_leave_requests drop constraint %I',c.conname);
  end loop;
end $$;
alter table public.special_leave_requests add constraint special_leave_dates_ordered check(end_date>=start_date);
create index special_leave_requests_by_profile on public.special_leave_requests(profile_id,requested_at desc);

create or replace function public.get_special_leave()
returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
  if auth.uid() is null or public.is_claimed_user() is not true then raise exception 'Profile access required.' using errcode='42501'; end if;
  return jsonb_build_object('enabled',true,'catalogVersion',2,
    'types',(select jsonb_agg(jsonb_build_object('id',t.id,'label',t.label,'statusId',t.status_id,'color',s.color,'active',t.active)
      order by t.created_at,t.id) from public.special_leave_types t join public.shift_statuses s on s.id=t.status_id),
    -- Read-only compatibility fields for the short migration-before-client-deploy interval.
    'policies','[]'::jsonb,
    'occasions',coalesce((select jsonb_agg(jsonb_build_object('id',o.id,'profileId',o.profile_id,'typeId',o.type_id,
      'occasionDate',o.occasion_date,'country',o.country,'allowanceDays',o.allowance_days,'countingMethod',o.counting_method,
      'usedDays',(select coalesce(sum(r.charged_days),0) from public.special_leave_requests r where r.occasion_id=o.id and r.status='approved')))
      from public.special_leave_occasions o where public.special_leave_can_request(o.profile_id)),'[]'::jsonb),
    'requests',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'profileId',r.profile_id,'occasionId',r.occasion_id,
      'typeId',r.type_id,'typeLabel',r.type_label,'statusId',r.status_id,'startDate',r.start_date,'endDate',r.end_date,
      'note',r.note,'status',r.status,'requestedDays',r.requested_days,'chargedDays',r.charged_days,
      'requestedAt',r.requested_at,'decidedAt',r.decided_at,
      'chargedDates',coalesce((select jsonb_agg(d.shift_date order by d.shift_date) from public.special_leave_request_days d where d.request_id=r.id),'[]'::jsonb))
      order by r.requested_at desc,r.id) from public.special_leave_requests r where public.special_leave_can_request(r.profile_id)),'[]'::jsonb));
end $$;

create function public.special_leave_type_result()
returns jsonb language sql stable security definer set search_path=public as $$
  select jsonb_build_object('specialLeave',public.get_special_leave(),'statuses',(select jsonb_agg(to_jsonb(s) order by sort_order,id) from public.shift_statuses s));
$$;

create function public.add_special_leave_type(p_label text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare name text:=trim(coalesce(p_label,'')); type_id text:=gen_random_uuid()::text; shift_id text; previous public.special_leave_types;
begin
  if auth.uid() is null or public.is_claimed_user() is not true or public.current_role() is distinct from 'admin' then
    raise exception 'Only Admin can manage Special Leave types.' using errcode='42501';
  end if;
  if length(name) not between 1 and 80 then raise exception 'Enter a type name of up to 80 characters.'; end if;
  if exists(select 1 from public.special_leave_types where active and lower(label)=lower(name)) then
    raise exception 'An active Special Leave type already has this name.';
  end if;
  select * into previous from public.special_leave_types where lower(label)=lower(name) order by created_at limit 1 for update;
  if found then
    update public.special_leave_types set active=true,removed_at=null where id=previous.id;
    insert into public.audit_log(actor_id,action,entity_type,entity_id,detail)
      values(auth.uid(),'special_leave.type_added','special_leave_type',previous.id,jsonb_build_object('label',previous.label,'restored',true));
    return public.special_leave_type_result();
  end if;
  shift_id:='special_'||type_id;
  insert into public.shift_statuses(id,label,kind,color,sort_order)
    values(shift_id,case when name ~* '(^|[[:space:]])leave$' then name else name||' Leave' end,'leave','#b391c6',120);
  insert into public.special_leave_types(id,label,status_id) values(type_id,name,shift_id);
  insert into public.audit_log(actor_id,action,entity_type,entity_id,detail)
    values(auth.uid(),'special_leave.type_added','special_leave_type',type_id,jsonb_build_object('label',name));
  return public.special_leave_type_result();
end $$;

create function public.remove_special_leave_type(p_type text)
returns jsonb language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null or public.is_claimed_user() is not true or public.current_role() is distinct from 'admin' then
    raise exception 'Only Admin can manage Special Leave types.' using errcode='42501';
  end if;
  -- Shares the catalog row lock with submission. Removal never deletes type/status/history rows.
  perform 1 from public.special_leave_types where id=p_type for update;
  if not found then raise exception 'Special Leave type not found.'; end if;
  update public.special_leave_types set active=false,removed_at=coalesce(removed_at,now()) where id=p_type;
  insert into public.audit_log(actor_id,action,entity_type,entity_id,detail)
    values(auth.uid(),'special_leave.type_removed','special_leave_type',p_type,jsonb_build_object('removed_from_new_requests',true));
  return public.special_leave_type_result();
end $$;

create function public.special_leave_dates(p_profile uuid,p_start date,p_end date)
returns table(shift_date date) language plpgsql stable security definer set search_path=public as $$
begin
  if p_start is null or p_end is null or p_end<p_start then raise exception 'Choose a valid start and end date.'; end if;
  if exists(select 1 from public.schedule_overrides o join public.shift_statuses s on s.id=o.status_id
      where o.profile_id=p_profile and o.shift_date between p_start and p_end and (s.kind='leave' or o.status_id='low_day'))
    or exists(select 1 from public.low_day_credits c where c.profile_id=p_profile and c.worked_date between p_start and p_end and c.holiday_batch_id is null)
    then raise exception 'This range overlaps leave, a replacement day or confirmed work. Choose a different range.'; end if;
  return query select d.day::date from generate_series(p_start::timestamp,p_end::timestamp,interval '1 day') d(day);
end $$;

create or replace function public.special_leave_result(p_request uuid)
returns jsonb language sql stable security definer set search_path=public as $$
  select jsonb_build_object('requestId',r.id,'profileId',r.profile_id,'specialLeave',public.get_special_leave(),
    'overrides',coalesce((select jsonb_agg(to_jsonb(s)) from public.schedule_overrides s where s.profile_id=r.profile_id),'[]'::jsonb))
  from public.special_leave_requests r where r.id=p_request;
$$;

create function public.submit_special_leave_request(p_profile uuid,p_type text,p_start date,p_end date,p_note text default '')
returns jsonb language plpgsql security definer set search_path=public as $$
declare t public.special_leave_types; r public.special_leave_requests; days integer;
begin
  if public.special_leave_can_request(p_profile) is not true then raise exception 'You can only request for yourself or your managed teams.' using errcode='42501'; end if;
  perform public.lock_profile_structure(p_profile);
  if public.special_leave_can_request(p_profile) is not true then raise exception 'Profile access denied.' using errcode='42501'; end if;
  select * into t from public.special_leave_types where id=p_type for share;
  if not found or not t.active then raise exception 'Choose an available Special Leave type. Admin manages types in Settings.'; end if;
  select count(*) into days from public.special_leave_dates(p_profile,p_start,p_end);
  if exists(select 1 from public.special_leave_requests q where q.profile_id=p_profile and q.status='pending'
    and q.start_date<=p_end and q.end_date>=p_start) then raise exception 'Another pending Special Leave request overlaps these dates.'; end if;
  insert into public.special_leave_requests(profile_id,type_id,type_label,status_id,start_date,end_date,note,requested_days,requested_by)
    values(p_profile,t.id,t.label,t.status_id,p_start,p_end,trim(coalesce(p_note,'')),days,auth.uid()) returning * into r;
  insert into public.audit_log(actor_id,action,entity_type,entity_id,detail)
    values(auth.uid(),'special_leave.requested','special_leave_request',r.id::text,jsonb_build_object('profile_id',p_profile,'type',t.label));
  return public.special_leave_result(r.id);
end $$;

create or replace function public.decide_special_leave_request(p_request uuid,p_decision text)
returns jsonb language plpgsql security definer set search_path=public as $$
declare r public.special_leave_requests; days date[]; day date;
  prior public.schedule_overrides; saved public.schedule_overrides; entry public.special_leave_request_days;
  managed boolean; leave_status text; booking_note text; prior_context text;
begin
  if auth.uid() is null or public.is_claimed_user() is not true then raise exception 'Profile access required.' using errcode='42501'; end if;
  select * into r from public.special_leave_requests where id=p_request;
  if not found or public.special_leave_can_request(r.profile_id) is not true then raise exception 'Request access denied.' using errcode='42501'; end if;
  perform public.lock_profile_structure(r.profile_id);
  if public.special_leave_can_request(r.profile_id) is not true then raise exception 'Request access denied.' using errcode='42501'; end if;
  select * into r from public.special_leave_requests where id=p_request for update;
  managed:=coalesce(public.current_user_can_manage_profile(r.profile_id),false);
  if p_decision not in ('approved','rejected','cancelled') or p_decision is null then raise exception 'Choose a valid decision.'; end if;
  if p_decision in ('approved','rejected') and (not managed or r.status<>'pending') then raise exception 'Only a manager can decide a pending request.' using errcode='42501'; end if;
  if p_decision='cancelled' and (r.status not in ('pending','approved') or (r.status='approved' and not managed)) then raise exception 'Only a manager can cancel approved Special Leave.' using errcode='42501'; end if;
  if (p_decision='approved' or r.status='approved') and public.current_role()<>'admin'
    and r.start_date<(now() at time zone 'Africa/Cairo')::date then raise exception 'Only Admin can change past Special Leave.'; end if;
  leave_status:=r.status_id; booking_note:='Special leave request '||r.id::text;
  prior_context:=current_setting('app.special_leave_mutation',true);
  perform set_config('app.special_leave_mutation','on',true);
  if p_decision='approved' then
    select array_agg(shift_date order by shift_date) into days from public.special_leave_dates(r.profile_id,r.start_date,r.end_date);
    if coalesce(cardinality(days),0)=0 then raise exception 'Choose a valid leave range.'; end if;
    foreach day in array days loop
      select * into prior from public.schedule_overrides where profile_id=r.profile_id and shift_date=day for update;
      -- Daily REST edits may not take the profile lock. Recheck after locking each existing row;
      -- a concurrent insert into an empty date instead fails the unique profile/date constraint.
      if not exists(select 1 from public.special_leave_dates(r.profile_id,day,day)) then
        raise exception 'The schedule changed. Reload and review the eligible dates before approving.';
      end if;
      if prior.id is null then
        insert into public.schedule_overrides(profile_id,shift_date,status_id,note,created_by)
          values(r.profile_id,day,leave_status,booking_note,auth.uid()) returning * into saved;
      else
        update public.schedule_overrides s set status_id=leave_status,note=booking_note,updated_at=now()
          where s.id=prior.id returning * into saved;
      end if;
      insert into public.special_leave_request_days(request_id,profile_id,shift_date,override_id,prior_override)
        values(r.id,r.profile_id,day,saved.id,case when prior.id is null then null else to_jsonb(prior) end);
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
      jsonb_build_object('profile_id',r.profile_id,'type',r.type_label,'days',case when p_decision='approved' then cardinality(days) else r.charged_days end));
  return public.special_leave_result(r.id);
end $$;

-- Archived catalogs keep their labels/status IDs immutable, including through generic shift editing.
create or replace function public.guard_special_leave_status()
returns trigger language plpgsql set search_path=public as $$
begin
  if left(old.id,8)='special_' and (tg_op='DELETE' or new.id is distinct from old.id
    or new.kind<>'leave' or new.label is distinct from old.label) then
    raise exception 'Recorded Special Leave labels and statuses must be preserved. Manage types in Settings.';
  end if;
  if tg_op='DELETE' then return old; else return new; end if;
end $$;

create or replace function public.guard_special_leave_override()
returns trigger language plpgsql set search_path=public as $$
begin
  if tg_op='DELETE' and not exists(select 1 from public.employee_profiles where id=old.profile_id) then return old; end if;
  if (current_user<>'postgres' or current_setting('app.special_leave_mutation',true) is distinct from 'on') and (
    (tg_op<>'INSERT' and left(old.status_id,8)='special_') or (tg_op<>'DELETE' and left(new.status_id,8)='special_')
  ) then raise exception 'Manage this date through Requests → Special Leave.'; end if;
  if tg_op='DELETE' then return old; else return new; end if;
end $$;

-- Retain legacy policy/occasion records as history, with no supported write entry point.
revoke execute on function public.save_special_leave_policy(text,text,integer,text),
  public.submit_special_leave_request(uuid,text,date,date,date,text) from public,anon,authenticated;
revoke all on function public.special_leave_type_result(),public.special_leave_dates(uuid,date,date),
  public.add_special_leave_type(text),public.remove_special_leave_type(text),
  public.submit_special_leave_request(uuid,text,date,date,text) from public,anon,authenticated;
grant execute on function public.add_special_leave_type(text),public.remove_special_leave_type(text),
  public.submit_special_leave_request(uuid,text,date,date,text) to authenticated;

commit;
