-- Explicitly disabled thresholds and atomic daily-lead grid saves.
begin;
do $$ declare c record;begin
 for c in select conname from pg_constraint where conrelid='public.department_shift_staffing'::regclass and contype='c' and pg_get_constraintdef(oid) like '%danger_at_or_below < warning_below%' loop
  execute format('alter table public.department_shift_staffing drop constraint %I',c.conname);
 end loop;
end $$;
alter table public.department_shift_staffing add constraint staffing_warning_danger_order check(warning_below is null or danger_at_or_below is null or danger_at_or_below<=warning_below);
create or replace function public.save_department_shift_staffing(p_department uuid,p_rules jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
declare item jsonb;warning integer;danger integer;shift text;seen text[]:='{}';begin
 if auth.uid() is null or public.is_claimed_user() is not true or public.current_role() is distinct from 'admin' then raise exception 'Only Admin can change staffing thresholds.' using errcode='42501';end if;
 if not exists(select 1 from public.departments d where d.id=p_department and not d.is_container and not exists(select 1 from public.departments c where c.parent_department_id=d.id)) then raise exception 'Choose a department, not a container.';end if;
 if jsonb_typeof(p_rules) is distinct from 'array' or jsonb_array_length(p_rules)>4 then raise exception 'Choose valid shift thresholds.';end if;
 perform pg_advisory_xact_lock(hashtextextended('staffing:'||p_department::text,0));
 delete from public.department_shift_staffing where department_id=p_department;
 for item in select value from jsonb_array_elements(p_rules) loop
  shift:=item->>'statusId';if shift is null or shift not in ('morning','midday','night','ground') or shift=any(seen) then raise exception 'Choose each working shift once.';end if;seen:=array_append(seen,shift);
  warning:=(item->>'warningBelow')::integer;danger:=(item->>'dangerAtOrBelow')::integer;
  if coalesce((item->>'enabled')::boolean,true) is false or warning=0 and danger=0 then warning:=null;danger:=null;end if;
  if warning is not null or danger is not null then insert into public.department_shift_staffing(department_id,status_id,warning_below,danger_at_or_below,updated_by) values(p_department,shift,warning,danger,auth.uid());end if;
 end loop;
 insert into public.audit_log(actor_id,action,entity_type,entity_id,detail) values(auth.uid(),'staffing.thresholds_updated','department',p_department,jsonb_build_object('message','Department shift thresholds updated'));
 return public.get_department_shift_staffing();
end $$;

create function public.daily_lead_available(p_profile uuid,p_date date) returns boolean language sql stable security definer set search_path=public as $$
 select exists(select 1 from public.shift_statuses s left join public.schedule_overrides o on o.profile_id=p_profile and o.shift_date=p_date
  where s.id=coalesce(o.status_id,public.rotation_status_on(p_profile,p_date)) and s.kind='working' and s.id<>'ground'
  and not exists(select 1 from public.public_holidays h where h.holiday_date=p_date and h.day_off and (o.id is null or h.batch_id is not null and o.holiday_override_batch_id is distinct from h.batch_id) and public.holiday_applies(h,p_profile)));
$$;
revoke all on function public.daily_lead_available(uuid,date) from public,anon,authenticated;
create function public.save_daily_lead_assignments(p_rows jsonb) returns jsonb language plpgsql security definer set search_path=public as $$
declare item jsonb;dept uuid;pid uuid;dt date;today date:=(now() at time zone 'Africa/Cairo')::date;begin
 if auth.uid() is null or public.is_claimed_user() is not true then raise exception 'Profile access required.' using errcode='42501';end if;
 if jsonb_typeof(p_rows) is distinct from 'array' then raise exception 'Choose lead assignments.';end if;
 if jsonb_array_length(p_rows) not between 1 and 3660 then raise exception 'Choose lead assignments.';end if;
 perform pg_advisory_xact_lock(360036);perform pg_advisory_xact_lock(360051);
 if (select count(*) from jsonb_array_elements(p_rows))<>(select count(distinct (value->>'departmentId',(value->>'date')::date)) from jsonb_array_elements(p_rows)) then raise exception 'Choose one lead per department and day.';end if;
 for item in select value from jsonb_array_elements(p_rows) order by value->>'departmentId',value->>'date' loop
  dept:=(item->>'departmentId')::uuid;dt:=(item->>'date')::date;
  if dept is null or dt is null or not isfinite(dt) or public.current_role() is distinct from 'admin' and (public.current_role() is distinct from 'lead' or dt<today or public.current_user_can_manage_department(dept) is not true) then raise exception 'This date or department is locked.' using errcode='42501';end if;
 end loop;
 perform 1 from public.departments where id in(select (value->>'departmentId')::uuid from jsonb_array_elements(p_rows)) order by id for update;
 perform 1 from public.employee_profiles where id in(select nullif(value->>'profileId','')::uuid from jsonb_array_elements(p_rows)) order by id for update;
 for item in select value from jsonb_array_elements(p_rows) order by value->>'departmentId',value->>'date' loop
  dept:=(item->>'departmentId')::uuid;dt:=(item->>'date')::date;pid:=nullif(item->>'profileId','')::uuid;
  if public.current_role() is distinct from 'admin' and (public.current_role() is distinct from 'lead' or dt<today or public.current_user_can_manage_department(dept) is not true) then raise exception 'This date or department is locked.' using errcode='42501';end if;
  if pid is not null and (public.profile_belongs_to_department(pid,dept) is not true or public.daily_lead_available(pid,dt) is not true) then raise exception 'Choose a team member who is available on that date.';end if;
  if pid is null then delete from public.department_daily_leads where department_id=dept and lead_date=dt;
  else insert into public.department_daily_leads(department_id,lead_date,lead_profile_id,created_by) values(dept,dt,pid,auth.uid()) on conflict(department_id,lead_date) do update set lead_profile_id=excluded.lead_profile_id,created_by=excluded.created_by;end if;
  insert into public.audit_log(actor_id,action,entity_type,entity_id,detail) values(auth.uid(),case when pid is null then 'department.lead_cleared' else 'department.lead_set' end,'department',dept,jsonb_build_object('date',dt,'profileId',pid));
 end loop;
 return jsonb_build_object('leads',coalesce((select jsonb_agg(to_jsonb(l)) from public.department_daily_leads l where exists(select 1 from jsonb_array_elements(p_rows) x where (x->>'departmentId')::uuid=l.department_id and (x->>'date')::date=l.lead_date)),'[]'::jsonb));
end $$;
revoke all on function public.save_daily_lead_assignments(jsonb) from public,anon;
grant execute on function public.save_daily_lead_assignments(jsonb) to authenticated;
commit;
