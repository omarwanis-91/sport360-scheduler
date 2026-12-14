-- Advisory thresholds only. Existing schedules, requests and balances are untouched.
begin;
create table public.department_shift_staffing (
 department_id uuid not null references public.departments(id) on delete cascade,
 status_id text not null check(status_id in ('morning','midday','night','ground')),
 warning_below integer check(warning_below between 0 and 1000),
 danger_at_or_below integer check(danger_at_or_below between 0 and 1000),
 updated_at timestamptz not null default now(), updated_by uuid not null,
 primary key(department_id,status_id),
 check(warning_below is not null or danger_at_or_below is not null),
 check(warning_below is null or danger_at_or_below is null or danger_at_or_below<warning_below)
);
alter table public.department_shift_staffing enable row level security;
revoke all on public.department_shift_staffing from public,anon,authenticated;

create function public.get_department_shift_staffing() returns jsonb
language plpgsql stable security definer set search_path=public as $$
begin
 if auth.uid() is null or public.is_claimed_user() is not true then raise exception 'Profile access required.' using errcode='42501';end if;
 return jsonb_build_object('enabled',true,'rules',coalesce((
  select jsonb_agg(jsonb_build_object('departmentId',department_id,'statusId',status_id,'warningBelow',warning_below,'dangerAtOrBelow',danger_at_or_below) order by department_id,status_id)
  from public.department_shift_staffing where public.current_user_can_access_department(department_id)
 ),'[]'::jsonb));
end $$;

create function public.save_department_shift_staffing(p_department uuid,p_rules jsonb) returns jsonb
language plpgsql security definer set search_path=public as $$
declare item jsonb; warning integer; danger integer; shift text; seen text[]:='{}';
begin
 if auth.uid() is null or public.is_claimed_user() is not true or public.current_role() is distinct from 'admin' then raise exception 'Only Admin can change staffing thresholds.' using errcode='42501';end if;
 if not exists(select 1 from public.departments d where d.id=p_department and not d.is_container and not exists(select 1 from public.departments c where c.parent_department_id=d.id)) then raise exception 'Choose a department, not a container.';end if;
 if jsonb_typeof(p_rules) is distinct from 'array' or jsonb_array_length(p_rules)>4 then raise exception 'Choose valid shift thresholds.';end if;
 perform pg_advisory_xact_lock(hashtextextended('staffing:'||p_department::text,0));
 delete from public.department_shift_staffing where department_id=p_department;
 for item in select value from jsonb_array_elements(p_rules) loop
  shift:=item->>'statusId';
  if shift is null or shift not in ('morning','midday','night','ground') or shift=any(seen) then raise exception 'Choose each working shift once.';end if;
  seen:=array_append(seen,shift);
  warning:=(item->>'warningBelow')::integer;danger:=(item->>'dangerAtOrBelow')::integer;
  if warning is not null or danger is not null then
   insert into public.department_shift_staffing(department_id,status_id,warning_below,danger_at_or_below,updated_by) values(p_department,shift,warning,danger,auth.uid());
  end if;
 end loop;
 insert into public.audit_log(actor_id,action,entity_type,entity_id,detail) values(auth.uid(),'staffing.thresholds_updated','department',p_department,jsonb_build_object('message','Department shift thresholds updated'));
 return public.get_department_shift_staffing();
end $$;
revoke all on function public.get_department_shift_staffing(),public.save_department_shift_staffing(uuid,jsonb) from public,anon;
grant execute on function public.get_department_shift_staffing(),public.save_department_shift_staffing(uuid,jsonb) to authenticated;
commit;
