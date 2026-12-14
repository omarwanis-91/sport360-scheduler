// Converts a read-only table export into the same shape used by the local adapter.
// No Supabase client is created, and no production RPC (including renewal) is called.
export function snapshotState(snapshot, photos = {}) {
  const t = snapshot.tables;
  const rows = name => t[name] || [];
  const override = r => r && ({id:r.id,profileId:r.profile_id,date:r.shift_date,statusId:r.status_id,note:r.note || '',holidayOverrideBatchId:r.holiday_override_batch_id || null});
  const departments = rows('departments').map(r=>({id:r.id,name:r.name,parentDepartmentId:r.parent_department_id,isContainer:r.is_container,coverageTarget:r.min_available_people}));
  const profiles = rows('employee_profiles').map(r=>({
    id:r.id,employeeId:r.employee_code,name:r.full_name,email:r.email,title:r.title,
    seniorityLevel:r.seniority_level,leadEligible:r.is_department_lead,departmentId:r.department_id,
    departmentIds:[...new Set([r.department_id,...rows('employee_profile_departments').filter(m=>m.profile_id===r.id).map(m=>m.department_id)].filter(Boolean))],
    scheduleGroupDepartmentId:rows('profile_schedule_placements').find(p=>p.profile_id===r.id)?.department_id || null,
    photo:'',photoRef:photos[r.id] ? `demo-photo:${r.id}` : '',
    userId:r.user_id,basedIn:r.based_in,yearlyVacationDays:r.yearly_vacation_days,
    remainingVacationDays:r.remaining_vacation_days,annualBalanceYear:r.annual_balance_year,annualCarriedDays:r.annual_carried_days || 0
  })).sort((a,b)=>a.name.localeCompare(b.name));
  const users = profiles.filter(p=>p.userId).map(p=>({id:p.userId,email:p.email,profileId:p.id,role:rows('user_roles').find(r=>r.user_id===p.userId)?.role || 'employee'}));
  const leadTeams = (profileId, scope) => {
    const inScope = id => id===scope || departments.some(d=>d.id===id && d.parentDepartmentId && inScope(d.parentDepartmentId));
    return (profiles.find(p=>p.id===profileId)?.departmentIds || []).filter(id=>inScope(id)&&!departments.some(d=>d.parentDepartmentId===id));
  };
  const leadRotation = r=>({id:r.id,departmentId:r.department_id,effectiveStart:r.effective_start,pattern:r.pattern});
  const specialDays=rows('special_leave_request_days');
  return {
    staffing:{enabled:true,rules:rows("department_shift_staffing").map(r=>({departmentId:r.department_id,statusId:r.status_id,warningBelow:r.warning_below,dangerAtOrBelow:r.danger_at_or_below}))},
    currentUserId:users.find(u=>u.role==='admin')?.id,users,profiles,departments,
    userRoles:rows('user_roles').map(r=>({userId:r.user_id,role:r.role})),onboardingSubmissions:[],
    statuses:rows('shift_statuses').sort((a,b)=>a.sort_order-b.sort_order).map(r=>({id:r.id,label:r.label,kind:r.kind,color:r.color})),
    rotationVersions:rows('rotation_versions').map(r=>({id:r.id,profileId:r.profile_id,effectiveStart:r.effective_start,pattern:r.pattern})),
    departmentLeadRotations:rows('department_lead_rotation_versions').map(leadRotation),
    inheritedLeadRotations:rows('department_lead_rotation_versions').filter(r=>departments.some(d=>d.parentDepartmentId===r.department_id)).flatMap(r=>departments.filter(d=>d.parentDepartmentId===r.department_id).map(d=>({
      id:`inherited:${r.id}:${d.id}`,sourceKey:r.department_id,departmentId:d.id,effectiveStart:r.effective_start,
      pattern:r.pattern.map(id=>leadTeams(id,r.department_id).includes(d.id)?id:'')
    }))),
    rotationRanges:rows('rotation_ranges').map(r=>{
      const extra=rows('rotation_range_lead_teams').filter(x=>x.range_id===r.id);
      const ids=[...new Set([...leadTeams(r.profile_id,r.department_id),...extra.map(x=>x.department_id)])];
      return {id:r.id,revision:r.revision,profileId:r.profile_id,departmentId:r.department_id,effectiveStart:r.effective_start,effectiveEnd:r.effective_end,pattern:r.pattern,
        leadDays:r.lead_days,leadDepartmentIds:ids,leadDaysByDepartment:{...Object.fromEntries(leadTeams(r.profile_id,r.department_id).filter(()=>r.lead_days).map(id=>[id,r.lead_days])),...Object.fromEntries(extra.map(x=>[x.department_id,x.lead_days]))}};
    }),
    scheduleOverrides:rows('schedule_overrides').map(override),
    departmentLeads:rows('department_daily_leads').map(r=>({id:r.id,departmentId:r.department_id,date:r.lead_date,profileId:r.lead_profile_id})),
    vacationRequests:rows('vacation_requests').map(r=>({id:r.id,profileId:r.profile_id,startDate:r.start_date,endDate:r.end_date,reason:r.reason || '',status:r.status,requestedAt:r.requested_at,decidedBy:r.decided_by,decidedAt:r.decided_at,deductedDays:r.deducted_days,deductedDaysByYear:r.deducted_days_by_year || {},chargeYear:r.charge_year,timeOffRequestId:r.time_off_request_id || null})),
    annualBalances:rows('annual_balance_years').map(r=>({profileId:r.profile_id,year:r.balance_year,allowance:r.allowance_days,remaining:r.remaining_days,carried:r.carried_days || 0,source:r.source})),
    lowDayCredits:rows('low_day_credits').map(r=>({id:r.id,profileId:r.profile_id,workedDate:r.worked_date,dueDate:r.due_date,workedStatusId:r.worked_status_id,reason:r.reason,replacementDate:r.replacement_date,holidayGrantId:r.holiday_grant_id,holidayBatchId:r.holiday_batch_id,holidayName:r.holiday_name,annualRequestId:r.annual_request_id,priorOverride:override(r.prior_override),workedOverrideBefore:override(r.worked_override_before)})),
    lowDayExpiryDays:rows('low_day_settings')[0]?.expiry_days || 30,
    publicHolidays:rows('public_holidays').map(r=>({id:r.id,date:r.holiday_date,name:r.name,dayOff:r.day_off,departmentIds:r.department_ids || [],organizationWide:!r.batch_id&&!r.department_ids?.length,profileIds:r.selected_profiles || undefined,batchId:r.batch_id,eligibleCountries:r.eligible_countries,eligibleProfileIds:rows('holiday_entitlements').find(e=>e.batch_id===r.batch_id)?.profile_ids})),
    holidayEntitlements:rows('holiday_entitlements').map(r=>({batchId:r.batch_id,profileIds:r.profile_ids,days:r.days,expiryDays:r.expiry_days,eligibleCountries:r.eligible_countries})),
    scheduleEvents:rows('schedule_events').map(r=>({id:r.id,title:r.title,startsOn:r.starts_on,endsOn:r.ends_on,departmentIds:r.department_ids || [],organizationWide:r.organization_wide,editable:true})),
    specialLeave:{enabled:true,catalogVersion:2,skipWeekends:true,
      types:rows('special_leave_types').map(r=>({id:r.id,label:r.label,statusId:r.status_id,active:r.active,color:rows('shift_statuses').find(s=>s.id===r.status_id)?.color})),
      occasions:[],
      requests:rows('special_leave_requests').map(r=>({id:r.id,profileId:r.profile_id,occasionId:r.occasion_id,typeId:r.type_id,typeLabel:r.type_label,statusId:r.status_id,startDate:r.start_date,endDate:r.end_date,note:r.note,status:r.status,requestedDays:r.requested_days,chargedDays:r.charged_days,requestedAt:r.requested_at,decidedAt:r.decided_at,timeOffRequestId:r.time_off_request_id || null,chargedDates:specialDays.filter(d=>d.request_id===r.id&&!d.excluded_weekend&&d.active).map(d=>d.shift_date)})),
      days:specialDays.map(r=>({requestId:r.request_id,profileId:r.profile_id,date:r.shift_date,overrideId:r.override_id,prior:override(r.prior_override),active:r.active,excludedWeekend:r.excluded_weekend}))
    },
    timeOff:{enabled:true,holidayLifecycle:true,holidayAllowances:true,
      policies:rows('holiday_window_policies').map(r=>({id:r.id,effectiveFrom:r.effective_from,days:r.days})),
      announcements:rows('holiday_announcements').map(r=>({id:r.id,name:r.name,dates:r.official_dates,countries:r.countries,days:r.entitlement,countryAllowances:r.country_allowances||{},personExceptions:rows('holiday_person_exceptions').filter(e=>e.holiday_id===r.id).map(e=>({profileId:e.profile_id,days:e.days})),dueDate:r.due_date,legacy:r.legacy,removedAt:r.removed_at||null})),
      grants:rows('holiday_day_grants').map(r=>({id:r.id,holidayId:r.holiday_id,profileId:r.profile_id,unit:r.unit,dueDate:r.due_date,assignedDate:r.assigned_date,legacyCreditId:r.legacy_credit_id,workedDate:r.worked_date,workedStatusId:r.worked_status_id,workedBefore:override(r.worked_override_before)})),
      requests:rows('time_off_requests').map(r=>({id:r.id,profileId:r.profile_id,intent:r.intent,holidayId:r.holiday_id,specialTypeId:r.special_type_id,chargeYear:r.charge_year,reason:r.reason,status:r.status,originalDates:r.original_dates,requestedAt:r.requested_at,decidedAt:r.decided_at,
        days:rows('time_off_days').filter(d=>d.request_id===r.id).sort((a,b)=>a.day.localeCompare(b.day)).map(d=>({date:d.day,source:d.source,status:d.status,grantId:d.grant_id,creditId:d.credit_id || d.archived_credit_id,annualRequestId:d.annual_request_id,specialRequestId:d.special_request_id,previousSource:d.previous_source,prior:override(d.prior_override)}))})),
      events:rows('time_off_events').map(r=>({id:r.id,profileId:r.profile_id,requestId:r.request_id,message:r.message,createdAt:r.created_at})).sort((a,b)=>b.createdAt.localeCompare(a.createdAt))
    },
    auditLog:rows('audit_log').map(r=>({id:r.id,actorId:r.actor_id,action:r.action,entityType:r.entity_type,entityId:r.entity_id,detail:r.detail?.message || '',createdAt:r.created_at})).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)),
    lowDaysEnabled:true,holidaySelectionEnabled:true,holidayShiftOverridesEnabled:true,holidayEntitlementsEnabled:true,schedulePlacementEnabled:true,eventsEnabled:true,rotationRangesEnabled:true,rotationTeamScopesEnabled:true,rotationCopyTeamsEnabled:true
  };
}
