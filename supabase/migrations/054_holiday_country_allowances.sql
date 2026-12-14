-- New declarations snapshot country allowances and optional individual exceptions.
-- Existing grants, allocations, requests and balances are deliberately untouched.
begin;
alter table public.holiday_announcements add column country_allowances jsonb not null default '{}'::jsonb check(jsonb_typeof(country_allowances)='object');
create table public.holiday_person_exceptions(
 holiday_id uuid not null references public.holiday_announcements,
 profile_id uuid not null references public.employee_profiles,
 days integer not null check(days between 0 and 366),
 primary key(holiday_id,profile_id)
);
alter table public.holiday_person_exceptions enable row level security;
revoke all on public.holiday_person_exceptions from public,anon,authenticated;

alter function public.get_time_off_workflow() rename to get_time_off_workflow_before_country_allowances;
revoke all on function public.get_time_off_workflow_before_country_allowances() from public,anon,authenticated;
create function public.get_time_off_workflow() returns jsonb language plpgsql stable security definer set search_path=public as $$
declare result jsonb;begin
 result:=public.get_time_off_workflow_before_country_allowances();
 result:=jsonb_set(result,'{announcements}',coalesce((select jsonb_agg(item||jsonb_build_object(
  'countryAllowances',h.country_allowances,
  'personExceptions',coalesce((select jsonb_agg(jsonb_build_object('profileId',e.profile_id,'days',e.days) order by e.profile_id) from public.holiday_person_exceptions e where e.holiday_id=h.id and public.time_off_access(e.profile_id)),'[]'::jsonb)
 )) from jsonb_array_elements(result->'announcements') item join public.holiday_announcements h on h.id=(item->>'id')::uuid),'[]'::jsonb));
 return result||'{"holidayAllowances":true}'::jsonb;
end $$;
revoke all on function public.get_time_off_workflow() from public,anon;
grant execute on function public.get_time_off_workflow() to authenticated;

create function public.declare_time_off_holiday(p_input jsonb) returns uuid language plpgsql security definer set search_path=public as $$
declare dates date[];countries text[];country text;country_days jsonb;person_days jsonb;normalized jsonb:='{}';entry record;item jsonb;eligible uuid[]:='{}';p record;
 amount integer;total integer;policy public.holiday_window_policies;h public.holiday_announcements;d public.time_off_days;g public.holiday_day_grants;was_approved boolean;
 today date:=(now() at time zone 'Africa/Cairo')::date;
begin
 if auth.uid() is null or public.is_claimed_user() is not true or public.current_role() is distinct from 'admin' then raise exception 'Only claimed Admin declares public holidays.' using errcode='42501';end if;
 perform pg_advisory_xact_lock(360036);perform pg_advisory_xact_lock(360051);
 if jsonb_typeof(p_input) is distinct from 'object' or jsonb_typeof(p_input->'dates') is distinct from 'array' or jsonb_typeof(p_input->'countries') is distinct from 'array' then raise exception 'Choose countries and official dates.';end if;
 if exists(select 1 from jsonb_array_elements(p_input->'dates') x where jsonb_typeof(x)<>'string' or x#>>'{}' !~ '^\d{4}-\d{2}-\d{2}$') then raise exception 'Choose valid official dates.';end if;
 select array_agg(distinct x::date order by x::date) into dates from jsonb_array_elements_text(p_input->'dates')x;
 select array_agg(distinct x) into countries from jsonb_array_elements_text(p_input->'countries')x;
 total:=cardinality(dates);
 if total is null or total not between 1 and 366 or cardinality(countries) is null or not countries<@array['EGY','UAE','KSA']::text[] or array_position(countries,null) is not null or length(trim(coalesce(p_input->>'name',''))) not between 1 and 100 then raise exception 'Choose a name, countries and official dates.';end if;
 country_days:=coalesce(p_input->'countryAllowances','{}'::jsonb);person_days:=coalesce(p_input->'personExceptions','[]'::jsonb);
 if jsonb_typeof(country_days) is distinct from 'object' then raise exception 'Choose valid country allowances.';end if;
 for entry in select * from jsonb_each(country_days) loop
  if not entry.key=any(countries) or jsonb_typeof(entry.value)<>'number' or entry.value::text !~ '^(0|[1-9][0-9]{0,2})$' then raise exception 'Country allowances must be whole days for selected countries.';end if;
  if (entry.value::text)::integer>total then raise exception 'Country allowances cannot exceed the official dates.';end if;
 end loop;
 foreach country in array countries loop normalized:=normalized||jsonb_build_object(country,coalesce((country_days->>country)::integer,total));end loop;
 if jsonb_typeof(person_days) is distinct from 'array' then raise exception 'Choose valid person exceptions.';end if;
 if jsonb_array_length(person_days)>1000 then raise exception 'Choose valid person exceptions.';end if;
 -- Country and identity eligibility are checked against locked profiles, not client snapshots.
 for p in select id,based_in from public.employee_profiles where based_in=any(countries) or array['EGY','UAE','KSA']::text[]<@countries order by id for update loop eligible:=array_append(eligible,p.id);end loop;
 for item in select value from jsonb_array_elements(person_days) loop
  if jsonb_typeof(item) is distinct from 'object' or jsonb_typeof(item->'profileId') is distinct from 'string' or jsonb_typeof(item->'days') is distinct from 'number' or (item->>'days') !~ '^(0|[1-9][0-9]{0,2})$' then raise exception 'Choose valid person exceptions.';end if;
  if (item->>'days')::integer>total or not (item->>'profileId')::uuid=any(eligible) then raise exception 'Person exceptions must use eligible people and no more than the official dates.';end if;
 end loop;
 if (select count(*) from jsonb_array_elements(person_days))<>(select count(distinct value->>'profileId') from jsonb_array_elements(person_days)) then raise exception 'Choose distinct people for exceptions.';end if;
 select * into strict policy from public.holiday_window_policies where effective_from<=dates[1] order by effective_from desc limit 1;
 insert into public.holiday_announcements(name,official_dates,countries,entitlement,due_date,policy_id,country_allowances)
  values(trim(p_input->>'name'),dates,countries,total,dates[total]+policy.days,policy.id,normalized) returning * into h;
 insert into public.holiday_person_exceptions(holiday_id,profile_id,days) select h.id,(value->>'profileId')::uuid,(value->>'days')::integer from jsonb_array_elements(person_days);
 for p in select id,based_in from public.employee_profiles where id=any(eligible) order by id loop
  select days into amount from public.holiday_person_exceptions where holiday_id=h.id and profile_id=p.id;
  amount:=coalesce(amount,(normalized->>p.based_in)::integer,total);
  insert into public.holiday_day_grants(holiday_id,profile_id,unit,due_date) select h.id,p.id,n,h.due_date from generate_series(1,amount)n;
 end loop;
 -- Reconcile only explicitly planned Annual dates, limited by each person's actual grants.
 for d in select dayrow.* from public.time_off_days dayrow join public.time_off_requests request on request.id=dayrow.request_id where request.intent='planned_holiday' and dayrow.source='annual' and dayrow.status in ('pending','approved') and dayrow.day>=today and dayrow.day=any(h.official_dates) order by request.requested_at,dayrow.day,dayrow.id for update of dayrow loop
  select grantrow.* into g from public.holiday_day_grants grantrow where grantrow.holiday_id=h.id and profile_id=d.profile_id and assigned_date is null and not exists(select 1 from public.time_off_days used where used.grant_id=grantrow.id and used.status in ('pending','approved')) order by unit limit 1 for update;
  if g.id is null then continue;end if;
  was_approved:=d.status='approved';if was_approved then perform public.time_off_release_day(d.id);end if;
  update public.time_off_days set source='holiday',previous_source='annual',grant_id=g.id,status='pending' where id=d.id;
  if was_approved then perform public.time_off_apply_day(d.id);end if;
  insert into public.time_off_events(profile_id,request_id,message) values(d.profile_id,d.request_id,d.day||': Planned holiday leave now uses '||h.name||'.');
 end loop;
 insert into public.audit_log(actor_id,action,entity_type,entity_id,detail) values(auth.uid(),'holiday.declared','holiday',h.id,jsonb_build_object('officialDays',total,'countryAllowances',normalized,'personExceptions',jsonb_array_length(person_days)));
 return h.id;
end $$;
revoke all on function public.declare_time_off_holiday(jsonb) from public,anon,authenticated;

alter function public.time_off_command(text,jsonb) rename to time_off_command_before_country_allowances;
revoke all on function public.time_off_command_before_country_allowances(text,jsonb) from public,anon,authenticated;
create function public.time_off_command(p_action text,p_input jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
declare hid uuid;batch jsonb;batches jsonb:='[]';begin
 if auth.uid() is null or public.is_claimed_user() is not true then raise exception 'Profile access required.' using errcode='42501';end if;
 perform pg_advisory_xact_lock(360036);perform pg_advisory_xact_lock(360051);
 if p_action in ('announce','create_holiday') then
  if public.current_role() is distinct from 'admin' then raise exception 'Only Admin declares public holidays.' using errcode='42501';end if;
  if p_action='create_holiday' and (jsonb_typeof(coalesce(p_input->'batches','[]'::jsonb)) is distinct from 'array') then raise exception 'Choose valid allocations.';end if;
  if p_action='create_holiday' and jsonb_array_length(coalesce(p_input->'batches','[]'::jsonb))>1000 then raise exception 'Choose valid allocations.';end if;
  hid:=public.declare_time_off_holiday(p_input);
  if p_action='create_holiday' then
   for batch in select value from jsonb_array_elements(coalesce(p_input->'batches','[]'::jsonb)) loop batches:=batches||jsonb_build_array(batch||jsonb_build_object('holidayId',hid,'intent','holiday'));end loop;
   if jsonb_array_length(batches)>0 then perform public.time_off_command_before_country_allowances('allocate',jsonb_build_object('batches',batches));end if;
  end if;
  return jsonb_build_object('holidayId',hid,'workflow',public.get_time_off_workflow());
 end if;
 return public.time_off_command_before_country_allowances(p_action,p_input);
end $$;
revoke all on function public.time_off_command(text,jsonb) from public,anon;
grant execute on function public.time_off_command(text,jsonb) to authenticated;
commit;
