-- Holiday declarations, person-level entitlement, exact-date requests and shared decisions.
begin;
create table public.holiday_window_policies(id uuid primary key default gen_random_uuid(),effective_from date not null unique,days integer not null check(days between 1 and 365),created_at timestamptz not null default now(),created_by uuid);
insert into public.holiday_window_policies(effective_from,days) select '1900-01-01',expiry_days from public.low_day_settings;
create table public.holiday_announcements(id uuid primary key default gen_random_uuid(),name text not null check(length(trim(name)) between 1 and 100),official_dates date[] not null check(cardinality(official_dates) between 1 and 366),countries text[] not null check(cardinality(countries)>0 and countries<@array['EGY','UAE','KSA']::text[]),entitlement integer not null check(entitlement between 1 and 366),due_date date not null,policy_id uuid references public.holiday_window_policies,legacy boolean not null default false,legacy_row_id uuid,created_at timestamptz not null default now());
create table public.holiday_day_grants(id uuid primary key default gen_random_uuid(),holiday_id uuid not null references public.holiday_announcements,profile_id uuid not null references public.employee_profiles,unit integer not null check(unit>0),due_date date not null,assigned_date date,worked_date date,worked_status_id text,worked_override_before jsonb,legacy_credit_id uuid unique references public.low_day_credits,unique(holiday_id,profile_id,unit));
create table public.time_off_requests(id uuid primary key default gen_random_uuid(),profile_id uuid not null references public.employee_profiles,intent text not null check(intent in ('annual','holiday','low_day','planned_holiday','special')),holiday_id uuid references public.holiday_announcements,special_type_id text references public.special_leave_types,charge_year integer,reason text not null default '' check(length(reason)<=500),status text not null default 'pending' check(status in ('pending','approved','rejected','cancelled')),original_dates date[],requested_by uuid not null,requested_at timestamptz not null default now(),decided_by uuid,decided_at timestamptz);
create table public.time_off_days(id uuid primary key default gen_random_uuid(),request_id uuid not null references public.time_off_requests,profile_id uuid not null references public.employee_profiles,day date not null,source text not null check(source in ('annual','holiday','late_holiday','low_day','special')),status text not null default 'pending' check(status in ('pending','approved','rejected','cancelled','worked')),grant_id uuid references public.holiday_day_grants,credit_id uuid references public.low_day_credits,archived_credit_id uuid,annual_request_id uuid references public.vacation_requests,special_request_id uuid references public.special_leave_requests,prior_override jsonb,previous_source text,unique(request_id,day));
create unique index time_off_one_active_date on public.time_off_days(profile_id,day) where status in ('pending','approved');
create unique index time_off_one_grant on public.time_off_days(grant_id) where status in ('pending','approved');
create unique index time_off_one_low_day on public.time_off_days(credit_id) where status in ('pending','approved');
create table public.time_off_events(id uuid primary key default gen_random_uuid(),profile_id uuid not null references public.employee_profiles,request_id uuid references public.time_off_requests,message text not null,created_at timestamptz not null default now());
alter table public.vacation_requests add column time_off_request_id uuid references public.time_off_requests;
alter table public.special_leave_requests add column time_off_request_id uuid references public.time_off_requests;
alter table public.low_day_credits add column holiday_grant_id uuid references public.holiday_day_grants;
do $$ declare t text; begin foreach t in array array['holiday_window_policies','holiday_announcements','holiday_day_grants','time_off_requests','time_off_days','time_off_events'] loop execute format('alter table public.%I enable row level security',t);execute format('revoke all on public.%I from public,anon,authenticated',t);end loop;end $$;

create function public.time_off_manage(p_profile uuid) returns boolean language sql stable security definer set search_path=public as $$
 select auth.uid() is not null and public.is_claimed_user() and (public.current_role()='admin' or public.current_role()='lead' and public.current_user_can_manage_profile(p_profile)); $$;
create function public.time_off_access(p_profile uuid) returns boolean language sql stable security definer set search_path=public as $$
 select auth.uid() is not null and public.is_claimed_user() and (p_profile=public.current_profile_id() or public.time_off_manage(p_profile)); $$;
create function public.time_off_available(p_profile uuid,p_day date,p_exclude uuid default null) returns boolean language sql stable security definer set search_path=public as $$
 select p_day is not null and isfinite(p_day) and exists(select 1 from public.annual_eligible_dates(p_profile,p_day,p_day))
 and not exists(select 1 from public.time_off_days where profile_id=p_profile and day=p_day and status in ('pending','approved','worked') and request_id is distinct from p_exclude)
 and not exists(select 1 from public.holiday_day_grants where profile_id=p_profile and worked_date=p_day)
 and not exists(select 1 from public.vacation_requests where profile_id=p_profile and status='pending' and time_off_request_id is null and p_day between start_date and end_date)
 and not exists(select 1 from public.special_leave_requests where profile_id=p_profile and status='pending' and time_off_request_id is null and p_day between start_date and end_date); $$;

create function public.get_time_off_workflow() returns jsonb language plpgsql stable security definer set search_path=public as $$
begin
 if auth.uid() is null or public.is_claimed_user() is not true then raise exception 'Profile access required.' using errcode='42501';end if;
 return jsonb_build_object('enabled',true,
 'policies',coalesce((select jsonb_agg(jsonb_build_object('id',id,'effectiveFrom',effective_from,'days',days) order by effective_from) from public.holiday_window_policies),'[]'::jsonb),
 'announcements',coalesce((select jsonb_agg(jsonb_build_object('id',h.id,'name',h.name,'dates',h.official_dates,'countries',h.countries,'days',h.entitlement,'dueDate',h.due_date,'legacy',h.legacy)) from public.holiday_announcements h where public.current_role()='admin' or exists(select 1 from public.holiday_day_grants g where g.holiday_id=h.id and public.time_off_access(g.profile_id))),'[]'::jsonb),
 'grants',coalesce((select jsonb_agg(jsonb_build_object('id',g.id,'holidayId',g.holiday_id,'profileId',g.profile_id,'unit',g.unit,'dueDate',g.due_date,'assignedDate',g.assigned_date,'legacyCreditId',g.legacy_credit_id,'workedDate',g.worked_date,'workedStatusId',g.worked_status_id)) from public.holiday_day_grants g where public.time_off_access(g.profile_id)),'[]'::jsonb),
 'requests',coalesce((select jsonb_agg(jsonb_build_object('id',r.id,'profileId',r.profile_id,'intent',r.intent,'holidayId',r.holiday_id,'specialTypeId',r.special_type_id,'chargeYear',r.charge_year,'reason',r.reason,'status',r.status,'originalDates',r.original_dates,'requestedAt',r.requested_at,'decidedAt',r.decided_at,'days',coalesce((select jsonb_agg(jsonb_build_object('date',d.day,'source',d.source,'status',d.status,'grantId',d.grant_id,'creditId',coalesce(d.credit_id,d.archived_credit_id),'annualRequestId',d.annual_request_id,'specialRequestId',d.special_request_id,'previousSource',d.previous_source) order by d.day) from public.time_off_days d where d.request_id=r.id),'[]'::jsonb)) order by r.requested_at desc) from public.time_off_requests r where public.time_off_access(r.profile_id)),'[]'::jsonb),
 'events',coalesce((select jsonb_agg(jsonb_build_object('id',e.id,'profileId',e.profile_id,'requestId',e.request_id,'message',e.message,'createdAt',e.created_at) order by e.created_at desc) from public.time_off_events e where public.time_off_access(e.profile_id)),'[]'::jsonb));
end $$;

-- One private allocator is shared by requests, supervisor substitutions and direct allocation.
create function public.time_off_plan(p_request uuid,p_dates date[]) returns void language plpgsql security definer set search_path=public as $$
declare r public.time_off_requests; dt date; g public.holiday_day_grants; c public.low_day_credits; src text;
begin
 select * into strict r from public.time_off_requests where id=p_request;
 if cardinality(p_dates) not between 1 and 366 or array_position(p_dates,null) is not null or cardinality(p_dates)<>(select count(distinct d) from unnest(p_dates)d) then raise exception 'Choose 1–366 distinct working dates.';end if;
 foreach dt in array p_dates loop
  if not public.time_off_available(r.profile_id,dt,r.id) then raise exception '% is not an available working day.',dt;end if;
  g:=null;c:=null;src:=case when r.intent='special' then 'special' else 'annual' end;
  if r.intent in ('holiday','planned_holiday') then
   select grantrow.* into g from public.holiday_day_grants grantrow join public.holiday_announcements h on h.id=grantrow.holiday_id
   where grantrow.profile_id=r.profile_id and grantrow.assigned_date is null and (r.holiday_id is null or h.id=r.holiday_id)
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

create function public.time_off_assign_grant(p_grant uuid,p_day date) returns void language plpgsql security definer set search_path=public as $$
declare g public.holiday_day_grants; h public.holiday_announcements;
begin
 select * into strict g from public.holiday_day_grants where id=p_grant for update;
 select * into strict h from public.holiday_announcements where id=g.holiday_id;
 perform set_config('sport360.holiday_grant',g.id::text,true);
 if g.legacy_credit_id is not null and exists(select 1 from public.low_day_credits where id=g.legacy_credit_id and replacement_date is not null) then
  perform public.book_low_day(g.legacy_credit_id,null);
 end if;
 -- Convert an old organization/team-wide row to its saved person roster only when it is edited.
 if h.legacy_row_id is not null and exists(select 1 from public.public_holidays where id=h.legacy_row_id and batch_id is null) then
  update public.public_holidays set batch_id=h.id,selected_profiles=array(select profile_id from public.holiday_day_grants where holiday_id=h.id and assigned_date=holiday_date),department_ids='{}' where id=h.legacy_row_id;
 end if;
 -- Remove this person's previous allocation without disturbing anyone else's dates.
 update public.public_holidays set selected_profiles=array_remove(selected_profiles,g.profile_id) where batch_id=h.id and g.profile_id=any(selected_profiles) and cardinality(selected_profiles)>1 and holiday_date=g.assigned_date;
 delete from public.public_holidays where batch_id=h.id and selected_profiles=array[g.profile_id] and holiday_date=g.assigned_date;
 if p_day is not null then
  insert into public.public_holidays(holiday_date,name,day_off,department_ids,batch_id,selected_profiles,eligible_countries)
   values(p_day,h.name,true,'{}',h.id,array[g.profile_id],h.countries)
   on conflict(batch_id,holiday_date) where batch_id is not null do update set selected_profiles=array(select distinct x from unnest(public_holidays.selected_profiles||excluded.selected_profiles)x);
 end if;
 update public.holiday_day_grants set assigned_date=p_day where id=g.id;
end $$;

create function public.time_off_apply_day(p_day uuid) returns void language plpgsql security definer set search_path=public as $$
declare d public.time_off_days;r public.time_off_requests;child uuid;result jsonb;
begin
 select * into strict d from public.time_off_days where id=p_day for update;
 select * into strict r from public.time_off_requests where id=d.request_id;
 if d.status<>'pending' then raise exception 'This date is already decided.';end if;
 if not public.time_off_available(r.profile_id,d.day,r.id) then raise exception 'The schedule changed. Review %.',d.day;end if;
 perform set_config('sport360.time_off',r.id::text,true);
 update public.time_off_days set prior_override=(select to_jsonb(o) from public.schedule_overrides o where profile_id=r.profile_id and shift_date=d.day) where id=d.id;
 if d.source in ('holiday','late_holiday') then
  if exists(select 1 from public.holiday_day_grants where id=d.grant_id and assigned_date is not null) then raise exception 'Holiday entitlement changed.';end if;
  perform public.time_off_assign_grant(d.grant_id,d.day);
 elsif d.source='low_day' then perform public.book_low_day(d.credit_id,d.day);
 elsif d.source='special' then
  insert into public.special_leave_requests(profile_id,type_id,type_label,status_id,start_date,end_date,note,requested_days,requested_by,time_off_request_id) select r.profile_id,t.id,t.label,t.status_id,d.day,d.day,r.reason,1,r.requested_by,r.id from public.special_leave_types t where t.id=r.special_type_id returning id into child;
  perform public.decide_special_leave_request(child,'approved');update public.time_off_days set special_request_id=child where id=d.id;
 else
  insert into public.vacation_requests(profile_id,start_date,end_date,reason,charge_year,time_off_request_id) values(r.profile_id,d.day,d.day,r.reason,r.charge_year,r.id) returning id into child;
  perform public.decide_vacation_request(child,'approved');update public.time_off_days set annual_request_id=child where id=d.id;
 end if;
 update public.time_off_days set status='approved' where id=d.id;
end $$;

create function public.time_off_release_day(p_day uuid) returns void language plpgsql security definer set search_path=public as $$
declare d public.time_off_days;r public.time_off_requests;old public.schedule_overrides;
begin
 select * into strict d from public.time_off_days where id=p_day for update;select * into strict r from public.time_off_requests where id=d.request_id;
 perform set_config('sport360.time_off',r.id::text,true);
 if d.status='approved' then
  if d.source in ('holiday','late_holiday') then perform public.time_off_assign_grant(d.grant_id,null);
  elsif d.source='low_day' then perform public.book_low_day(d.credit_id,null);
  elsif d.source='special' then perform public.decide_special_leave_request(d.special_request_id,'cancelled');
  else
   perform public.refund_worked_annual(r.profile_id,d.day,'Vacation request '||d.annual_request_id::text);
   delete from public.schedule_overrides where profile_id=r.profile_id and shift_date=d.day and note='Vacation request '||d.annual_request_id::text;
   if d.prior_override is not null then
    old:=jsonb_populate_record(null::public.schedule_overrides,d.prior_override);
    insert into public.schedule_overrides(id,profile_id,shift_date,status_id,note,created_by,holiday_override_batch_id) values(old.id,old.profile_id,old.shift_date,old.status_id,old.note,old.created_by,old.holiday_override_batch_id);
   end if;
  end if;
 end if;
 update public.time_off_days set status='cancelled' where id=d.id;
end $$;

-- Preserve all pre-existing allocations, shortfall bookings and deadlines. No schedule/Annual rewrites.
insert into public.holiday_announcements(id,name,official_dates,countries,entitlement,due_date,legacy)
 select h.batch_id,min(h.name),array_agg(distinct h.holiday_date order by h.holiday_date),coalesce(e.eligible_countries,array['EGY','UAE','KSA']),coalesce(e.days,count(distinct h.holiday_date)::integer),max(h.holiday_date)+coalesce(e.expiry_days,30),true
 from public.public_holidays h left join public.holiday_entitlements e on e.batch_id=h.batch_id where h.batch_id is not null group by h.batch_id,e.eligible_countries,e.days,e.expiry_days;
insert into public.holiday_announcements(id,name,official_dates,countries,entitlement,due_date,legacy,legacy_row_id)
 select id,name,array[holiday_date],coalesce(eligible_countries,array['EGY','UAE','KSA']),1,holiday_date+30,true,id
 from public.public_holidays where batch_id is null and day_off;
do $$ declare h public.holiday_announcements;p uuid;dt date;unit integer;c public.low_day_credits;gid uuid;begin
 for h in select * from public.holiday_announcements where legacy_row_id is not null loop
  insert into public.holiday_day_grants(holiday_id,profile_id,unit,due_date,assigned_date)
   select h.id,p.id,1,h.due_date,h.official_dates[1] from public.employee_profiles p join public.public_holidays old on old.id=h.legacy_row_id where public.holiday_applies(old,p.id);
 end loop;
 for h in select * from public.holiday_announcements where legacy_row_id is null loop
  for p in select distinct id from (select unnest(e.profile_ids) id from public.holiday_entitlements e where batch_id=h.id union select unnest(selected_profiles) id from public.public_holidays where batch_id=h.id) eligible loop
   unit:=0;
   for dt in select distinct holiday_date from public.public_holidays where batch_id=h.id and p=any(selected_profiles) order by holiday_date loop
    unit:=unit+1;insert into public.holiday_day_grants(holiday_id,profile_id,unit,due_date,assigned_date) values(h.id,p,unit,h.due_date,dt);
   end loop;
   for c in select * from public.low_day_credits where holiday_batch_id=h.id and profile_id=p and reason='holiday_shortfall' order by holiday_credit_number,id loop
    unit:=unit+1;insert into public.holiday_day_grants(holiday_id,profile_id,unit,due_date,assigned_date,legacy_credit_id) values(h.id,p,unit,c.due_date,c.replacement_date,c.id) returning id into gid;
    update public.low_day_credits set holiday_grant_id=gid where id=c.id;
   end loop;
   while unit<h.entitlement loop unit:=unit+1;insert into public.holiday_day_grants(holiday_id,profile_id,unit,due_date) values(h.id,p,unit,h.due_date);end loop;
  end loop;
 end loop;
end $$;

create function public.time_off_command(p_action text,p_input jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
declare r public.time_off_requests;d public.time_off_days;g public.holiday_day_grants;h public.holiday_announcements;policy public.holiday_window_policies;
 dates date[];countries text[];pid uuid;rid uuid;hid uuid;dt date;uid uuid;result jsonb;was_approved boolean;first_year integer;today date:=(now() at time zone 'Africa/Cairo')::date;
begin
 if auth.uid() is null or public.is_claimed_user() is not true then raise exception 'Profile access required.' using errcode='42501';end if;
 -- Global policy/holiday writes serialize; every person mutation also locks the profile.
 perform pg_advisory_xact_lock(360036);
 perform pg_advisory_xact_lock(360051);
 if p_action='policy' then
  if public.current_role()<>'admin' then raise exception 'Only Admin manages holiday policy.' using errcode='42501';end if;
  insert into public.holiday_window_policies(effective_from,days,created_by) values((p_input->>'effectiveFrom')::date,(p_input->>'days')::integer,auth.uid());
 elsif p_action='announce' then
  if public.current_role()<>'admin' then raise exception 'Only Admin declares public holidays.' using errcode='42501';end if;
  select array_agg(distinct x::date order by x::date) into dates from jsonb_array_elements_text(p_input->'dates')x;
  select array_agg(distinct x) into countries from jsonb_array_elements_text(p_input->'countries')x;
  if cardinality(dates) not between 1 and 366 or cardinality(countries) is null then raise exception 'Choose countries and official dates.';end if;
  select * into strict policy from public.holiday_window_policies where effective_from<=dates[1] order by effective_from desc limit 1;
  insert into public.holiday_announcements(name,official_dates,countries,entitlement,due_date,policy_id) values(trim(p_input->>'name'),dates,countries,cardinality(dates),dates[cardinality(dates)]+policy.days,policy.id) returning * into h;hid:=h.id;
  for pid in select id from public.employee_profiles where based_in=any(countries) or array['EGY','UAE','KSA']::text[]<@countries order by id for update loop
   insert into public.holiday_day_grants(holiday_id,profile_id,unit,due_date) select h.id,pid,n,h.due_date from generate_series(1,h.entitlement)n;
  end loop;
  -- Only explicitly planned holiday leave is reconciled. Existing approval and exact charge year survive.
  for d in select dayrow.* from public.time_off_days dayrow join public.time_off_requests request on request.id=dayrow.request_id where request.intent='planned_holiday' and dayrow.source='annual' and dayrow.status in ('pending','approved') and dayrow.day>=today and dayrow.day=any(h.official_dates) order by request.requested_at,dayrow.day for update of dayrow loop
   select * into g from public.holiday_day_grants grantrow where grantrow.holiday_id=h.id and profile_id=d.profile_id and assigned_date is null and not exists(select 1 from public.time_off_days used where used.grant_id=grantrow.id and used.status in ('pending','approved')) order by unit limit 1 for update;
   if g.id is null then continue;end if;
   was_approved:=d.status='approved';if was_approved then perform public.time_off_release_day(d.id);end if;
   update public.time_off_days set source='holiday',previous_source='annual',grant_id=g.id,status='pending' where id=d.id;
   if was_approved then perform public.time_off_apply_day(d.id);end if;
   insert into public.time_off_events(profile_id,request_id,message) values(d.profile_id,d.request_id,d.day||': Planned holiday leave now uses '||h.name||'.');
  end loop;
 elsif p_action='allocate' then
  if jsonb_array_length(p_input->'batches') not between 1 and 1000 then raise exception 'Choose shifts to allocate.';end if;
  for result in select value from jsonb_array_elements(p_input->'batches') order by value->>'profileId' loop perform public.time_off_command('submit',result||'{"direct":true}'::jsonb);end loop;
 elsif p_action='submit' then
  pid:=(p_input->>'profileId')::uuid;if public.time_off_access(pid) is not true then raise exception 'Request access denied.' using errcode='42501';end if;
  perform 1 from public.employee_profiles where id=pid for update;
  if public.time_off_access(pid) is not true then raise exception 'Request access denied.' using errcode='42501';end if;
  if p_input->>'intent'='special' and not exists(select 1 from public.special_leave_types where id=p_input->>'specialTypeId' and active) then raise exception 'Choose an active Special Leave type.';end if;
  insert into public.time_off_requests(profile_id,intent,holiday_id,special_type_id,charge_year,reason,requested_by) values(pid,p_input->>'intent',nullif(p_input->>'holidayId','')::uuid,nullif(p_input->>'specialTypeId',''),(p_input->>'chargeYear')::integer,coalesce(p_input->>'reason',''),auth.uid()) returning * into r;rid:=r.id;
  select array_agg(x::date order by x::date) into dates from jsonb_array_elements_text(p_input->'dates')x;
  if r.holiday_id is not null and not exists(select 1 from public.holiday_day_grants where holiday_id=r.holiday_id and profile_id=pid) then raise exception 'Holiday access denied.';end if;
  perform public.time_off_plan(r.id,dates);
  if exists(select 1 from public.time_off_days where request_id=r.id and source='annual') then
   select min(balance_year) into first_year from public.annual_balance_years where profile_id=r.profile_id;
   if r.charge_year is null or r.charge_year<coalesce(first_year,public.annual_current_year()) or r.charge_year>public.annual_current_year()+1 then raise exception 'Choose a tracked Annual balance year through next year.';end if;
  end if;
  if coalesce((p_input->>'direct')::boolean,false) then
   if public.time_off_manage(pid) is not true then raise exception 'Allocation access denied.' using errcode='42501';end if;
   for d in select * from public.time_off_days where request_id=r.id and source in ('holiday','low_day') order by day loop perform public.time_off_apply_day(d.id);end loop;
   if not exists(select 1 from public.time_off_days where request_id=r.id and status='pending') then update public.time_off_requests set status='approved',decided_by=auth.uid(),decided_at=now() where id=r.id;end if;
  end if;
 elsif p_action='return_grant' then
  select * into strict g from public.holiday_day_grants where id=(p_input->>'grantId')::uuid;
  if public.time_off_manage(g.profile_id) is not true then raise exception 'Allocation access denied.' using errcode='42501';end if;
  perform 1 from public.employee_profiles where id=g.profile_id for update;
  select * into strict g from public.holiday_day_grants where id=g.id for update;
  if g.assigned_date is null or g.assigned_date<today then raise exception 'Only upcoming holiday bookings can be returned. Taken days stay in history.';end if;
  select * into d from public.time_off_days where grant_id=g.id and status='approved';
  if d.id is not null then
   perform public.time_off_release_day(d.id);
   update public.time_off_requests set status=case when exists(select 1 from public.time_off_days where request_id=d.request_id and status='pending') then 'pending' when exists(select 1 from public.time_off_days where request_id=d.request_id and status in ('approved','worked')) then 'approved' else 'cancelled' end where id=d.request_id;
  else perform public.time_off_assign_grant(g.id,null);end if;
  insert into public.time_off_events(profile_id,request_id,message) values(g.profile_id,d.request_id,g.assigned_date||': Holiday booking returned to balance.');
 elsif p_action='restore_work' then
  select * into strict g from public.holiday_day_grants where id=(p_input->>'grantId')::uuid;
  if public.time_off_manage(g.profile_id) is not true then raise exception 'Allocation access denied.' using errcode='42501';end if;
  perform 1 from public.employee_profiles where id=g.profile_id for update;
  select * into strict g from public.holiday_day_grants where id=g.id for update;
  if g.worked_date is null or g.assigned_date is not null or exists(select 1 from public.time_off_days where grant_id=g.id and status in ('pending','approved')) then raise exception 'Cancel the new booking before restoring this holiday.';end if;
  if not exists(select 1 from public.schedule_overrides where profile_id=g.profile_id and shift_date=g.worked_date and status_id=g.worked_status_id) then raise exception 'The worked shift changed. Review it first.';end if;
  select request_id into rid from public.time_off_days where grant_id=g.id and day=g.worked_date and status='worked';
  perform set_config('sport360.time_off',coalesce(rid::text,''),true);
  delete from public.schedule_overrides where profile_id=g.profile_id and shift_date=g.worked_date;
  if g.worked_override_before is not null then
   insert into public.schedule_overrides(id,profile_id,shift_date,status_id,note,created_by,holiday_override_batch_id)
    select id,profile_id,shift_date,status_id,note,created_by,holiday_override_batch_id from jsonb_populate_record(null::public.schedule_overrides,g.worked_override_before);
  end if;
  perform public.time_off_assign_grant(g.id,g.worked_date);
  update public.time_off_days set status='approved' where grant_id=g.id and day=g.worked_date and status='worked';
  update public.holiday_day_grants set worked_date=null,worked_status_id=null,worked_override_before=null where id=g.id;
 elsif p_action in ('decide','cancel') then
  select * into strict r from public.time_off_requests where id=(p_input->>'requestId')::uuid;
  if public.time_off_access(r.profile_id) is not true then raise exception 'Request access denied.' using errcode='42501';end if;
  perform 1 from public.employee_profiles where id=r.profile_id for update;
  select * into strict r from public.time_off_requests where id=r.id for update;
  if p_action='cancel' then
   if r.status not in ('pending','approved') then raise exception 'This request is already closed.';end if;
   if exists(select 1 from public.time_off_days where request_id=r.id and (status='worked' or status='approved' and day<today)) then raise exception 'Taken days stay in history. Ask Admin about historical corrections.';end if;
   for d in select * from public.time_off_days where request_id=r.id and status in ('pending','approved') order by day loop perform public.time_off_release_day(d.id);end loop;
   update public.time_off_requests set status='cancelled' where id=r.id;
   insert into public.time_off_events(profile_id,request_id,message) values(r.profile_id,r.id,'Request cancelled; unused days restored.');
  else
   if public.time_off_manage(r.profile_id) is not true or r.status<>'pending' then raise exception 'Decision access denied.' using errcode='42501';end if;
   if p_input->>'decision'='rejected' then
    update public.time_off_days set status='rejected' where request_id=r.id and status='pending';
    update public.time_off_requests set status=case when exists(select 1 from public.time_off_days where request_id=r.id and status='approved') then 'approved' else 'rejected' end,decided_by=auth.uid(),decided_at=now() where id=r.id;
   elsif p_input->>'decision'='approved' then
    if p_input ? 'dates' then
     if exists(select 1 from public.time_off_days where request_id=r.id and status='approved') then raise exception 'Only fully pending requests can be rescheduled.';end if;
     select array_agg(x::date order by x::date) into dates from jsonb_array_elements_text(p_input->'dates')x;
     if cardinality(dates)<>(select count(*) from public.time_off_days where request_id=r.id) then raise exception 'Choose the same number of substitute days.';end if;
     update public.time_off_requests set original_dates=coalesce(original_dates,(select array_agg(day order by day) from public.time_off_days where request_id=r.id)) where id=r.id;
     delete from public.time_off_days where request_id=r.id;perform public.time_off_plan(r.id,dates);
    end if;
    for d in select * from public.time_off_days where request_id=r.id and status='pending' order by day loop perform public.time_off_apply_day(d.id);end loop;
    update public.time_off_requests set status='approved',decided_by=auth.uid(),decided_at=now() where id=r.id;
   else raise exception 'Choose approved or rejected.';end if;
   insert into public.time_off_events(profile_id,request_id,message) values(r.profile_id,r.id,case when p_input ? 'dates' then 'Approved with substitute dates.' else 'Request '||(p_input->>'decision')||'.' end);
  end if;
 else raise exception 'Unknown time-off action.';end if;
 insert into public.audit_log(actor_id,action,entity_type,entity_id,detail) values(auth.uid(),'time_off.'||p_action,'profile',coalesce(pid,r.profile_id,public.current_profile_id())::text,jsonb_build_object('request_id',rid,'holiday_id',hid));
 return jsonb_build_object('workflow',public.get_time_off_workflow(),'requestId',rid,'holidayId',hid);
end $$;

-- Reservations cannot be bypassed using the previous direct Low Days booking endpoint.
create function public.guard_time_off_credit() returns trigger language plpgsql security definer set search_path=public as $$
declare owner_request uuid;begin
 if tg_op='DELETE' then
  if exists(select 1 from public.time_off_days where credit_id=old.id and status in ('pending','approved')) then raise exception 'This credit belongs to a time-off request. Review that request.';end if;
  update public.time_off_days set archived_credit_id=old.id,credit_id=null where credit_id=old.id;
  return old;
 end if;
 if new.replacement_date is distinct from old.replacement_date then
  if old.holiday_grant_id is not null and current_setting('sport360.holiday_grant',true) is distinct from old.holiday_grant_id::text then raise exception 'Use Holiday Days to manage this migrated entitlement.';end if;
  select request_id into owner_request from public.time_off_days where credit_id=old.id and status in ('pending','approved');
  if owner_request is not null and current_setting('sport360.time_off',true) is distinct from owner_request::text then raise exception 'This credit belongs to a time-off request. Review that request.';end if;
 end if;return new;end $$;
create trigger guard_time_off_credit before update or delete on public.low_day_credits for each row execute function public.guard_time_off_credit();


-- Old Annual and Special APIs cannot create a second pending request on reserved exact dates.
create function public.guard_time_off_overlap() returns trigger language plpgsql security definer set search_path=public as $$
begin
 if new.status='pending' and new.time_off_request_id is null and exists(select 1 from public.time_off_days where profile_id=new.profile_id and day between new.start_date and new.end_date and status in ('pending','approved')) then raise exception 'An active time-off request already covers these dates.';end if;
 return new;
end $$;
create trigger guard_time_off_overlap before insert or update of profile_id,start_date,end_date on public.vacation_requests for each row execute function public.guard_time_off_overlap();
create trigger guard_time_off_overlap before insert or update of profile_id,start_date,end_date on public.special_leave_requests for each row execute function public.guard_time_off_overlap();

-- Legacy child rows retain old accounting APIs, but only their owning workflow can mutate them.
create function public.guard_time_off_child() returns trigger language plpgsql security definer set search_path=public as $$
declare rid uuid;pid uuid;begin
 rid:=case when tg_op='DELETE' then old.time_off_request_id else coalesce(old.time_off_request_id,new.time_off_request_id) end;
 if rid is not null then
  pid:=case when tg_op='DELETE' then old.profile_id else new.profile_id end;
  if current_setting('sport360.time_off',true) is distinct from rid::text or not exists(select 1 from public.time_off_requests where id=rid and profile_id=pid) then raise exception 'Manage this recorded leave through its time-off request.';end if;
 end if;
 if tg_op='DELETE' then return old;end if;return new;
end $$;
create trigger guard_time_off_child before insert or update or delete on public.vacation_requests for each row execute function public.guard_time_off_child();
create trigger guard_time_off_child before insert or update or delete on public.special_leave_requests for each row execute function public.guard_time_off_child();
revoke all on function public.guard_time_off_child() from public,anon,authenticated;

-- Approved dates must be changed through their request, preserving credit and balance restoration.
create function public.guard_time_off_override() returns trigger language plpgsql security definer set search_path=public as $$
declare r uuid;p uuid;dt date;gid uuid;begin
 if tg_op='UPDATE' and (new.profile_id,new.shift_date) is distinct from (old.profile_id,old.shift_date) and (
  exists(select 1 from public.time_off_days where profile_id=old.profile_id and day=old.shift_date and status in ('approved','worked'))
  or exists(select 1 from public.holiday_day_grants where profile_id=old.profile_id and (assigned_date=old.shift_date or worked_date=old.shift_date))) then raise exception 'Manage this protected date through its time-off request.';end if;
 p:=case when tg_op='DELETE' then old.profile_id else new.profile_id end;dt:=case when tg_op='DELETE' then old.shift_date else new.shift_date end;
 select id into gid from public.holiday_day_grants where profile_id=p and assigned_date=dt limit 1;
 if gid is not null and current_setting('sport360.holiday_grant',true) is distinct from gid::text then raise exception 'Return this holiday booking or use Override day off.';end if;
 select request_id into r from public.time_off_days where profile_id=p and day=dt and status in ('approved','worked') order by status limit 1;
 if r is not null and current_setting('sport360.time_off',true) is distinct from r::text then raise exception 'Use the time-off request to change this approved date.';end if;
 if tg_op='DELETE' then return old;end if;return new;
end $$;
create trigger guard_time_off_override before insert or update or delete on public.schedule_overrides for each row execute function public.guard_time_off_override();

alter function public.confirm_low_day_work(uuid,date,text,text) rename to confirm_low_day_work_before_time_off;
revoke all on function public.confirm_low_day_work_before_time_off(uuid,date,text,text) from public,anon,authenticated;
create function public.confirm_low_day_work(p_profile uuid,p_date date,p_status text,p_note text default null)
returns jsonb language plpgsql security definer set search_path=public as $$
declare g public.holiday_day_grants;r uuid;result jsonb;saved public.schedule_overrides;prior jsonb;changed integer;
begin
 if public.time_off_manage(p_profile) is not true then raise exception 'Work confirmation access denied.' using errcode='42501';end if;
 if p_date is null or p_status is null or p_date>(now() at time zone 'Africa/Cairo')::date or p_status not in ('morning','midday','night','ground') or not exists(select 1 from public.shift_statuses where id=p_status and kind='working') then raise exception 'Choose a worked date and working shift.';end if;
 perform pg_advisory_xact_lock(360036);
 perform pg_advisory_xact_lock(360051);
 perform 1 from public.employee_profiles where id=p_profile for update;
 if exists(select 1 from public.holiday_day_grants where profile_id=p_profile and worked_date=p_date) or exists(select 1 from public.time_off_days where profile_id=p_profile and day=p_date and status='worked') then raise exception 'Work on this date is already confirmed.';end if;
 select request_id into r from public.time_off_days where profile_id=p_profile and day=p_date and status='approved';
 perform set_config('sport360.time_off',coalesce(r::text,''),true);
 select * into g from public.holiday_day_grants where profile_id=p_profile and assigned_date=p_date limit 1 for update;
 if g.id is not null then
  perform set_config('sport360.holiday_grant',g.id::text,true);
  select to_jsonb(o) into prior from public.schedule_overrides o where profile_id=p_profile and shift_date=p_date;
  perform public.time_off_assign_grant(g.id,null);
  update public.holiday_day_grants set worked_date=p_date,worked_status_id=p_status,worked_override_before=prior where id=g.id;
  insert into public.schedule_overrides(profile_id,shift_date,status_id,note,created_by) values(p_profile,p_date,p_status,coalesce(p_note,''),auth.uid())
   on conflict(profile_id,shift_date) do update set status_id=excluded.status_id,note=excluded.note,updated_at=now() returning * into saved;
  update public.time_off_days set status='worked' where grant_id=g.id and day=p_date and status='approved';
  insert into public.audit_log(actor_id,action,entity_type,entity_id,detail) values(auth.uid(),'time_off.holiday_worked','profile',p_profile::text,jsonb_build_object('grant_id',g.id,'date',p_date));
  return jsonb_build_object('timeOffWorkflow',true,'override',to_jsonb(saved));
 end if;
 result:=public.confirm_low_day_work_before_time_off(p_profile,p_date,p_status,p_note);
 update public.time_off_days set status='worked' where profile_id=p_profile and day=p_date and source='annual' and status='approved';get diagnostics changed=row_count;
 return result||jsonb_build_object('timeOffWorkflow',changed>0);
end $$;

alter function public.clear_low_day_work(uuid,date) rename to clear_low_day_work_before_time_off;
revoke all on function public.clear_low_day_work_before_time_off(uuid,date) from public,anon,authenticated;
create function public.clear_low_day_work(p_profile uuid,p_date date) returns jsonb language plpgsql security definer set search_path=public as $$
declare r uuid;result jsonb;changed integer;begin
 if public.time_off_manage(p_profile) is not true then raise exception 'Work confirmation access denied.' using errcode='42501';end if;
 select request_id into r from public.time_off_days where profile_id=p_profile and day=p_date and source='annual' and status='worked';
 perform set_config('sport360.time_off',coalesce(r::text,''),true);
 result:=public.clear_low_day_work_before_time_off(p_profile,p_date);
 update public.time_off_days set status='approved' where profile_id=p_profile and day=p_date and source='annual' and status='worked';get diagnostics changed=row_count;
 return result||jsonb_build_object('timeOffWorkflow',changed>0);
end $$;
revoke all on function public.guard_time_off_overlap(),public.guard_time_off_override(),public.confirm_low_day_work(uuid,date,text,text),public.clear_low_day_work(uuid,date) from public,anon;
revoke all on function public.guard_time_off_overlap(),public.guard_time_off_override() from authenticated;
grant execute on function public.confirm_low_day_work(uuid,date,text,text),public.clear_low_day_work(uuid,date) to authenticated;

-- Retire old holiday write entry points after preserving their records. The new client reads the capability flag.
do $$ declare fn record;begin for fn in select oid::regprocedure sig from pg_proc where pronamespace='public'::regnamespace and proname like 'save_%holiday%' loop execute 'revoke all on function '||fn.sig||' from public,anon,authenticated';end loop;end $$;
revoke all on function public.time_off_manage(uuid),public.time_off_access(uuid),public.time_off_available(uuid,date,uuid),public.time_off_plan(uuid,date[]),public.time_off_assign_grant(uuid,date),public.time_off_apply_day(uuid),public.time_off_release_day(uuid),public.guard_time_off_credit() from public,anon,authenticated;
revoke all on function public.get_time_off_workflow(),public.time_off_command(text,jsonb) from public,anon;
grant execute on function public.get_time_off_workflow(),public.time_off_command(text,jsonb) to authenticated;
commit;
