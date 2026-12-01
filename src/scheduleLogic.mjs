import { countryEligible } from "./countries.mjs";
export function byId(collection = [], id) {
  return collection.find((item) => item.id === id);
}

export function parseDate(iso) {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day);
}

export function toIso(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function addDays(iso, amount) {
  const date = parseDate(iso);
  date.setDate(date.getDate() + amount);
  return toIso(date);
}

export function dateDiff(startIso, endIso) {
  return Math.round((parseDate(endIso) - parseDate(startIso)) / 86400000);
}

export function weekdayIndex(iso) {
  const jsDay = parseDate(iso).getDay();
  return jsDay === 0 ? 6 : jsDay - 1;
}

export function datesBetween(startIso, endIso) {
  const days = Math.max(0, dateDiff(startIso, endIso));
  return Array.from({ length: days + 1 }, (_, index) => addDays(startIso, index));
}

export function isoWeekInfo(dateIso) {
  const localDate = parseDate(dateIso);
  const weekDate = new Date(Date.UTC(localDate.getFullYear(), localDate.getMonth(), localDate.getDate()));
  const isoDay = weekDate.getUTCDay() || 7;
  weekDate.setUTCDate(weekDate.getUTCDate() + 4 - isoDay);
  const year = weekDate.getUTCFullYear();
  const yearStart = new Date(Date.UTC(year, 0, 1));
  const week = Math.ceil((((weekDate - yearStart) / 86400000) + 1) / 7);
  return { week, year };
}

export function normalizeWeekPattern(pattern, defaultWeekPattern) {
  if (pattern?.length === 7) return [...pattern];
  return Array.from({ length: 7 }, (_, index) => pattern?.[index % pattern.length] || defaultWeekPattern[index]);
}

export function sanitizeRotationPattern(pattern, rotationStatusIds, defaultWeekPattern, fallback = "weekend") {
  return normalizeWeekPattern(pattern, defaultWeekPattern).map((statusId) => rotationStatusIds.includes(statusId) ? statusId : fallback);
}

export function roleForProfile(state, profile) {
  if (!profile?.userId) return "unclaimed";
  return state.userRoles?.find((role) => role.userId === profile.userId)?.role
    || state.users?.find((user) => user.id === profile.userId)?.role
    || "employee";
}

export function activeRotation(rotationVersions, profileId, dateIso, ranges = []) {
  const range=ranges.filter(r=>r.profileId===profileId&&r.effectiveStart<=dateIso&&r.effectiveEnd>=dateIso)
    .sort((a,b)=>b.revision-a.revision)[0];
  if(range)return {...range,isRange:true};
  return rotationVersions
    .filter((rotation) => rotation.profileId === profileId && rotation.effectiveStart <= dateIso)
    .sort((a, b) => b.effectiveStart.localeCompare(a.effectiveStart))[0];
}

export function latestRotationForProfile(rotationVersions, profileId) {
  return rotationVersions
    .filter((rotation) => rotation.profileId === profileId)
    .sort((a, b) => b.effectiveStart.localeCompare(a.effectiveStart))[0];
}

export function activeLeadRotation(leadRotations, departmentId, dateIso) {
  return leadRotations
    .filter((rotation) => rotation.departmentId === departmentId && rotation.effectiveStart <= dateIso)
    .sort((a, b) => b.effectiveStart.localeCompare(a.effectiveStart))[0];
}

export function rotationLeadTeamIds(state, profileId, scopeId) {
  const person=(state.profiles||[]).find(p=>p.id===profileId);
  const scope=departmentScopeIds(state,scopeId);
  return [...new Set([person?.departmentId,...(person?.departmentIds||[])].filter(Boolean))]
    .filter(id=>scope.has(id)&&!state.departments.some(d=>d.id===id&&d.isContainer)&&!state.departments.some(d=>d.parentDepartmentId===id));
}

export function inheritedRotationLeads(state) {
  if(state.inheritedLeadRotations)return state.inheritedLeadRotations;
  return (state.departmentLeadRotations||[]).flatMap(row=>{
    if(!state.departments.some(d=>d.parentDepartmentId===row.departmentId))return [];
    return [...departmentScopeIds(state,row.departmentId)].filter(id=>id!==row.departmentId&&!state.departments.some(d=>d.parentDepartmentId===id))
      .map(id=>({...row,id:`inherited:${row.id}:${id}`,departmentId:id,sourceKey:row.departmentId,
        pattern:row.pattern.map(profileId=>rotationLeadTeamIds(state,profileId,row.departmentId).includes(id)?profileId:'')}));
  });
}

function rangeLeadDays(range,departmentId,context) {
  if(range.leadDaysByDepartment)return range.leadDaysByDepartment[departmentId]||null;
  return (range.leadDepartmentIds||(context?rotationLeadTeamIds(context,range.profileId,range.departmentId):[range.departmentId])).includes(departmentId)?range.leadDays:null;
}

export function weeklyLeadPattern(leadRotations, departmentId, dateIso, ranges = [], context = null) {
  const rotation = activeLeadRotation(leadRotations || [], departmentId, dateIso);
  let pattern=Array.from({ length: 7 }, (_, day) => rotation?.pattern?.[day] || "");
  if(context){
    const inherited=inheritedRotationLeads({...context,departmentLeadRotations:leadRotations}).filter(r=>r.departmentId===departmentId&&r.effectiveStart<=dateIso);
    const sources=[...new Set(inherited.map(r=>r.sourceKey))];
    for(const row of sources.map(key=>activeLeadRotation(inherited.filter(r=>r.sourceKey===key),departmentId,dateIso)).filter(Boolean).sort((a,b)=>a.effectiveStart.localeCompare(b.effectiveStart))){
      if(rotation&&rotation.effectiveStart>=row.effectiveStart)continue;
      pattern=pattern.map((id,day)=>row.pattern[day]||id);
    }
  }
  for(const range of ranges.filter(r=>rangeLeadDays(r,departmentId,context)&&r.effectiveStart<=dateIso&&r.effectiveEnd>=dateIso).sort((a,b)=>a.revision-b.revision)) {
    pattern=applyExplicitLeadDays(pattern,range.profileId,rangeLeadDays(range,departmentId,context));
  }
  return pattern;
}

export function rotationRangeSnapshot(ranges,profileId) {
  return (ranges||[]).filter(r=>r.profileId===profileId).sort((a,b)=>a.revision-b.revision)
    .map(({id,profileId,departmentId,effectiveStart,effectiveEnd,pattern,leadDays,revision,leadDepartmentIds,leadDaysByDepartment})=>({id,profileId,departmentId,effectiveStart,effectiveEnd,pattern:[...pattern],leadDays:leadDays?[...leadDays]:null,revision,...(leadDepartmentIds?{leadDepartmentIds:[...leadDepartmentIds]}:{}),...(leadDaysByDepartment?{leadDaysByDepartment:structuredClone(leadDaysByDepartment)}:{})}));
}

export function applyExplicitLeadDays(pattern, profileId, leadDays) {
  return Array.from({ length: 7 }, (_, day) => leadDays[day]
    ? profileId
    : pattern[day] === profileId ? "" : pattern[day] || "");
}

export function rotationFutureVersions(state, departmentId, change, defaultStart) {
  departmentId=change.leadDepartmentId||departmentId;
  const start = change.effectiveStart || defaultStart;
  const order = (a, b) => a.effectiveStart.localeCompare(b.effectiveStart) || a.id.localeCompare(b.id);
  const snapshot = row => ({ id: row.id, effectiveStart: row.effectiveStart, pattern: [...row.pattern] });
  if (change.action === "reset" || change.effectiveEnd || change.applyPrimary===false) return { rotations: [], leads: [] };
  return {
    rotations: state.rotationVersions.filter(row => row.profileId === change.profileId && row.effectiveStart > start && row.id !== change.sourceVersionId).sort(order).map(snapshot),
    leads: change.preserveLeads ? [] : (state.departmentLeadRotations || []).filter(row => row.departmentId === departmentId && row.effectiveStart > start
      && row.pattern.some((id, day) => change.leadDays?.[day] ? id !== change.profileId : id === change.profileId)).sort(order).map(snapshot)
  };
}

// Used for unsaved previews and demo persistence; production validates again in the RPC.
export function applyRotationDrafts(state, scopeDepartmentId, changes, defaultStart) {
  const rotationVersions = structuredClone(state.rotationVersions);
  const departmentLeadRotations = structuredClone(state.departmentLeadRotations || []);
  const rotationRanges=structuredClone(state.rotationRanges||[]);
  let revision=Math.max(0,...rotationRanges.map(r=>r.revision||0));
  const ordered = changes.map(change => ({ ...change, effectiveStart: change.effectiveStart || defaultStart }))
    .sort((a, b) => a.effectiveStart.localeCompare(b.effectiveStart) || a.profileId.localeCompare(b.profileId));
  for (const change of ordered) {
    const departmentId=change.leadDepartmentId||scopeDepartmentId;
    if (change.action === "reset") {
      for(let i=rotationRanges.length-1;i>=0;i--)if(rotationRanges[i].profileId===change.profileId)rotationRanges.splice(i,1);
      for (let i = rotationVersions.length - 1; i >= 0; i--) {
        if (rotationVersions[i].profileId === change.profileId) rotationVersions.splice(i, 1);
      }
      departmentLeadRotations.forEach(row => { row.pattern = row.pattern.map(id => id === change.profileId ? "" : id); });
      continue;
    }
    const addRange=(start,end,id,leadMap)=>{
      if(!start||!end||end<start)throw new Error('Choose a valid rotation range.');
      const range={id:id||`draft-range:${change.profileId}:${start}:${end}`,profileId:change.profileId,departmentId,
        effectiveStart:start,effectiveEnd:end,pattern:[...change.pattern],leadDays:change.preserveLeads?null:[...change.leadDays],revision:++revision};
      if(leadMap){range.leadDaysByDepartment=structuredClone(leadMap);range.leadDepartmentIds=Object.keys(leadMap);range.leadDays=leadMap[departmentId]||null;}
      if(id){const existing=byId(rotationRanges,id);if(!existing||existing.profileId!==change.profileId)throw new Error('This range changed. Reload before editing.');if(existing.leadDaysByDepartment&&!change.preserveLeads)existing.leadDaysByDepartment[departmentId]=[...change.leadDays];Object.assign(existing,range);}
      else rotationRanges.push(range);
    };
    if(change.effectiveEnd&&change.applyPrimary!==false)addRange(change.effectiveStart,change.effectiveEnd,change.sourceRangeId);
    if(change.alsoRange)addRange(change.alsoRange.start,change.alsoRange.end,null,change.alsoLeadDaysByDepartment);
    if(change.effectiveEnd||change.applyPrimary===false)continue;
    if (change.futurePolicy === "replace") {
      for (let i = rotationVersions.length - 1; i >= 0; i--) {
        const row = rotationVersions[i];
        if (row.profileId === change.profileId && row.effectiveStart > change.effectiveStart && row.id !== change.sourceVersionId) rotationVersions.splice(i, 1);
      }
    }
    let existing;
    if (change.action === "move") {
      existing = byId(rotationVersions, change.sourceVersionId);
      if (!existing || existing.profileId !== change.profileId || existing.effectiveStart !== change.sourceEffectiveStart) {
        throw new Error("This saved version changed. Reload before correcting its date.");
      }
      if (rotationVersions.some(row => row.profileId === change.profileId && row.effectiveStart === change.effectiveStart && row.id !== existing.id)) {
        throw new Error("A rotation already exists on that date. Choose another date or edit that version.");
      }
      const previous = weeklyLeadPattern(departmentLeadRotations, departmentId, addDays(existing.effectiveStart, -1));
      const sourceLead = departmentLeadRotations.find(row => row.departmentId === departmentId && row.effectiveStart === existing.effectiveStart);
      if (sourceLead && change.effectiveStart > existing.effectiveStart) {
        sourceLead.pattern = sourceLead.pattern.map((id, day) => id === change.profileId ? previous[day] : id);
        if (JSON.stringify(sourceLead.pattern) === JSON.stringify(previous)) {
          departmentLeadRotations.splice(departmentLeadRotations.indexOf(sourceLead), 1);
        }
      }
      existing.effectiveStart = change.effectiveStart;
    } else {
      existing = rotationVersions.find(row => row.profileId === change.profileId && row.effectiveStart === change.effectiveStart);
    }
    if (existing) existing.pattern = [...change.pattern];
    else rotationVersions.push({ id: `draft:${change.profileId}:${change.effectiveStart}`, profileId: change.profileId,
      effectiveStart: change.effectiveStart, pattern: [...change.pattern] });
    if (change.preserveLeads) continue;
    const before = weeklyLeadPattern(departmentLeadRotations, departmentId, change.effectiveStart);
    const after = applyExplicitLeadDays(before, change.profileId, change.leadDays);
    if (before.some((id, day) => id !== after[day])) {
      const lead = departmentLeadRotations.find(row => row.departmentId === departmentId && row.effectiveStart === change.effectiveStart);
      if (lead) lead.pattern = after;
      else departmentLeadRotations.push({ id: `draft-lead:${departmentId}:${change.effectiveStart}`, departmentId,
        effectiveStart: change.effectiveStart, pattern: after });
    }
  }
  for (const change of ordered.filter(item => !item.effectiveEnd&&item.applyPrimary!==false&&item.futurePolicy === "replace" && item.action !== "reset" && !item.preserveLeads)) {
    departmentLeadRotations.filter(row => row.departmentId === (change.leadDepartmentId||scopeDepartmentId) && row.effectiveStart >= change.effectiveStart)
      .forEach(row => { row.pattern = applyExplicitLeadDays(row.pattern, change.profileId, change.leadDays); });
  }
  return { rotationVersions, departmentLeadRotations, rotationRanges };
}

function profileDepartmentIds(profile) {
  return Array.isArray(profile?.departmentIds) && profile.departmentIds.length
    ? profile.departmentIds
    : [profile?.departmentId].filter(Boolean);
}

function departmentScopeIds(state, departmentId) {
  const scope = new Set([departmentId].filter(Boolean));
  const visit = (parentId) => {
    (state.departments || [])
      .filter((department) => department.parentDepartmentId === parentId && !scope.has(department.id))
      .forEach((department) => {
        scope.add(department.id);
        visit(department.id);
      });
  };
  visit(departmentId);
  return scope;
}

export function departmentLeadForDate(state, departmentId, dateIso, { useDailyOverride = true } = {}) {
  const departmentScope = departmentScopeIds(state, departmentId);
  const validProfile = (profileId) => {
    const profile = byId(state.profiles, profileId);
    return profileDepartmentIds(profile).some((id) => departmentScope.has(id)) ? profile : null;
  };
  const override = useDailyOverride
    ? state.departmentLeads.find((item) => item.departmentId === departmentId && item.date === dateIso)
    : null;
  const overrideProfile = validProfile(override?.profileId);
  if (override && overrideProfile) return { profile: overrideProfile, source: "Daily override", override };

  const rotation = activeLeadRotation(state.departmentLeadRotations || [], departmentId, dateIso);
  const profile = validProfile(weeklyLeadPattern(state.departmentLeadRotations||[],departmentId,dateIso,state.rotationRanges||[],state)[weekdayIndex(dateIso)]);
  const range=(state.rotationRanges||[]).filter(r=>r.profileId===profile?.id&&r.effectiveStart<=dateIso&&r.effectiveEnd>=dateIso&&rangeLeadDays(r,departmentId,state)?.[weekdayIndex(dateIso)]).sort((a,b)=>b.revision-a.revision)[0];
  return { profile, source: range ? "Rotation range" : profile ? "Lead rotation" : "Unassigned", rotation,range };
}

export function holidayAppliesToProfile(state, holiday, profileId) {
  if (Array.isArray(holiday.profileIds)) return holiday.profileIds.includes(profileId);
  if (!holiday.batchId && !countryEligible(byId(state.profiles, profileId), holiday.eligibleCountries)) return false;
  return holiday.organizationWide || profileDepartmentIds(byId(state.profiles, profileId)).some((id) => holiday.departmentIds.includes(id));
}

export function publicHolidayForProfile(state, profileId, dateIso) {
  const matches = (state.publicHolidays || []).filter((holiday) =>
    holiday.date === dateIso && holidayAppliesToProfile(state, holiday, profileId));
  return matches.find((holiday) => holiday.dayOff) || matches[0] || null;
}

export function scheduleFor(state, profileId, dateIso) {
  const override = state.scheduleOverrides.find((entry) => entry.profileId === profileId && entry.date === dateIso);
  const rotation = activeRotation(state.rotationVersions, profileId, dateIso,state.rotationRanges||[]);
  const rotationStatus = rotation ? byId(state.statuses, rotation.pattern.length === 7
    ? rotation.pattern[weekdayIndex(dateIso)]
    : rotation.pattern[Math.max(0, dateDiff(rotation.effectiveStart, dateIso)) % rotation.pattern.length]) : null;
  const confirmedWork = state.lowDayCredits?.some((credit) =>
    credit.reason !== "holiday_shortfall" && credit.profileId === profileId && credit.workedDate === dateIso);
  const holiday = publicHolidayForProfile(state, profileId, dateIso);
  const protectedOverride = override?.statusId === "low_day" || byId(state.statuses,override?.statusId)?.kind === "leave";

  if (holiday?.dayOff && (!override || (holiday.batchId && !protectedOverride && !confirmedWork && override.holidayOverrideBatchId !== holiday.batchId))) {
    return { id: "public_holiday", label: "Public Holiday", holidayName: holiday.name, kind: "off", color: "#7edc98",
      source: "Public Holiday", note: holiday.name, rotation, rotationStatus };
  }

  if (override) {
    if (override.statusId === "low_day") {
      return { id: "low_day", label: "Replacement Day", kind: "off", color: "#ad89ce",
        source: "Low Days", note: override.note, override, rotation, rotationStatus };
    }
    return {
      ...byId(state.statuses, override.statusId),
      source: "Override",
      note: override.note,
      confirmedWork,
      override,
      rotation,
      rotationStatus
    };
  }

  if (!rotation) return { id: "empty", label: "Unassigned", color: "#3f3f46", kind: "off", source: "No rotation" };

  return { ...rotationStatus, source: "Rotation", rotation, rotationStatus, confirmedWork };
}

export function isAnnualEligibleSchedule(schedule) {
  return Boolean(
    schedule?.kind === "working"
    && !schedule.confirmedWork
    && !["weekend", "sick", "vacation"].includes(schedule.id)
  );
}

export function annualEligibleDates(state, profileId, startIso, endIso) {
  if (!startIso || !endIso || endIso < startIso) return [];
  return datesBetween(startIso, endIso)
    .filter((date) => isAnnualEligibleSchedule(scheduleFor(state, profileId, date)));
}

export function workdayCount(state, profileId, startIso, endIso) {
  return annualEligibleDates(state, profileId, startIso, endIso).length;
}
