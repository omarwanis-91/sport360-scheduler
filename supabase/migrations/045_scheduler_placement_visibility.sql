-- Read-only display scope for Scheduler; memberships and lead authorization are unchanged.
begin;

create or replace function public.get_profile_schedule_placements()
returns jsonb language sql stable security definer set search_path = public as $$
  with eligible as (
    select p.profile_id,p.department_id
    from public.profile_schedule_placements p
    where auth.uid() is not null and public.is_claimed_user()
      and public.current_user_can_read_profile(p.profile_id)
      and cardinality(public.profile_team_ids(p.profile_id)) > 1
      and p.department_id = any(public.profile_team_ids(p.profile_id))
  )
  select jsonb_build_object(
    'enabled',true,
    'placements',coalesce((
      select jsonb_agg(jsonb_build_object('profileId',p.profile_id,'departmentId',p.department_id))
      from eligible p where public.current_user_can_access_department(p.department_id)
    ),'[]'::jsonb),
    'schedulerVisibility',coalesce((
      select jsonb_agg(jsonb_build_object('profileId',p.profile_id,'departmentIds',
        case when public.current_user_can_access_department(p.department_id)
          then array[p.department_id] else '{}'::uuid[] end))
      from eligible p
    ),'[]'::jsonb)
  );
$$;

revoke all on function public.get_profile_schedule_placements() from public,anon;
grant execute on function public.get_profile_schedule_placements() to authenticated;

commit;
