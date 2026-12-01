-- Read-only checks after migration 049. All five rows must be true.
select 'Combined saves require a real assigned team and validate the selected scope' check_name,
  pg_get_functiondef('public.save_scoped_rotation_drafts(uuid,jsonb)'::regprocedure) like '%rotation_lead_team_ids%'
  and pg_get_functiondef('public.save_scoped_rotation_drafts(uuid,jsonb)'::regprocedure) like '%current_user_can_manage_department(p_department_id)%'
  and pg_get_functiondef('public.rotation_lead_team_ids(uuid,uuid)'::regprocedure) like '%not d.is_container%' passed
union all
select 'Team batches save atomically through bounded, permission-checked writes',
  pg_get_functiondef('public.save_scoped_rotation_drafts(uuid,jsonb)'::regprocedure) like '%save_bounded_rotation_drafts(team,chunk)%'
  and pg_get_functiondef('public.save_scoped_rotation_drafts(uuid,jsonb)'::regprocedure) like '%order by d.id for update%'
  and pg_get_functiondef('public.save_scoped_rotation_drafts(uuid,jsonb)'::regprocedure) like '%Team membership changed%'
union all
select 'Existing container ranges expose only eligible visible Lead teams',
  pg_get_functiondef('public.rotation_range_rows(uuid[])'::regprocedure) like '%leadDepartmentIds%'
  and pg_get_functiondef('public.rotation_range_rows(uuid[])'::regprocedure) like '%current_user_can_access_department(team)%'
  and pg_get_functiondef('public.rotation_range_rows(uuid[])'::regprocedure) like '%current_user_can_read_profile(r.profile_id)%'
union all
select 'Legacy weekly Lead history and Analytics use the same scoped projection',
  pg_get_functiondef('public.get_rotation_ranges()'::regprocedure) like '%inherited_rotation_leads()%'
  and pg_get_functiondef('public.get_schedule_analytics(integer,uuid,boolean)'::regprocedure) like '%inherited_rotation_leads()%'
  and pg_get_functiondef('public.inherited_rotation_leads()'::regprocedure) like '%current_user_can_access_department(team.id)%'
union all
select 'Helpers are private, unclaimed reads denied and writes authenticated',
  not has_function_privilege('authenticated','public.rotation_lead_team_ids(uuid,uuid)','execute')
  and not has_function_privilege('authenticated','public.inherited_rotation_leads()','execute')
  and not has_function_privilege('anon','public.save_scoped_rotation_drafts(uuid,jsonb)','execute')
  and has_function_privilege('authenticated','public.save_scoped_rotation_drafts(uuid,jsonb)','execute')
  and pg_get_functiondef('public.get_rotation_ranges()'::regprocedure) like '%is_claimed_user()%';
