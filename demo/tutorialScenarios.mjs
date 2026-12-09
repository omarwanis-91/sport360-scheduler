import {prepareTimeOffPractice} from './tutorialTimeOff.mjs?v=manager-tutorial-v3';
const after = (date, days) => {
  const value = new Date(date + "T12:00:00Z");
  value.setUTCDate(value.getUTCDate() + days);
  return value.toISOString().slice(0, 10);
};

export function preparePractice(state, teamId, lessonId, today) {
  const teams = state.departments.filter((team) =>
    !team.isContainer && !state.departments.some((child) => child.parentDepartmentId === team.id));
  const team = teams.find((item) => item.id === teamId) || teams[0];
  const members = state.profiles.filter((person) => person.departmentIds.includes(team.id));
  const roleOf = (person) => state.users.find((user) => user.id === person.userId)?.role;
  const actor = members.find((person) => person.seniorityLevel === "manager") || members[0];
  const employee = members.find((person) => person.id !== actor.id && person.seniorityLevel === "artist" && roleOf(person) !== "admin");
  const alternate = members.find((person) => ![actor.id, employee.id].includes(person.id) && roleOf(person) !== "admin") || employee;
  let date = after(today, 1);
  while (new Date(date + "T12:00:00Z").getUTCDay() !== 1) date = after(date, 1);
  const end = after(date, 2);
  actor.userId ||= "tutorial-manager-user";
  actor.seniorityLevel = "manager";
  actor.leadEligible = true;
  let account = state.users.find((user) => user.id === actor.userId);
  if (!account) {
    account = { id: actor.userId, email: actor.email, profileId: actor.id };
    state.users.push(account);
  }
  account.role = "lead";
  account.profileId = actor.id;
  state.userRoles = (state.userRoles || []).filter((role) => role.userId !== actor.userId);
  state.userRoles.push({ userId: actor.userId, role: "lead" });
  state.currentUserId = actor.userId;
  if (lessonId === "team-hybrid") {
    actor.departmentIds = teams.map((item) => item.id);
    employee.departmentIds = teams.map((item) => item.id);
    employee.scheduleGroupDepartmentId = null;
  }
  const participants = [...new Map([actor, employee, alternate].map((person) => [person.id, person])).values()];
  const ids = new Set(participants.map((person) => person.id));
  state.rotationRanges = (state.rotationRanges || []).filter(row => !ids.has(row.profileId) || row.effectiveEnd < today);
  state.specialLeave.requests = state.specialLeave.requests.filter(row => !ids.has(row.profileId) || row.endDate < today);
  state.specialLeave.days = state.specialLeave.days.filter(row => state.specialLeave.requests.some(r => r.id === row.requestId));
  state.rotationVersions = state.rotationVersions.filter((row) => !ids.has(row.profileId) || row.effectiveStart < today);
  for (const person of participants) {
    state.rotationVersions.push({
      id: "tutorial-rotation-" + person.id, profileId: person.id, effectiveStart: today,
      pattern: ["morning", "morning", "morning", "morning", "morning", "weekend", "weekend"]
    });
    person.leadEligible = true;
    person.annualBalanceYear ||= Number(today.slice(0, 4));
    person.remainingVacationDays = Math.max(12, person.remainingVacationDays);
    const balance = state.annualBalances.find((row) => row.profileId === person.id && row.year === person.annualBalanceYear);
    if (balance) balance.remaining = person.remainingVacationDays;
  }
  state.scheduleOverrides = state.scheduleOverrides.filter((row) =>
    !ids.has(row.profileId) || row.date < today || row.date > after(date, 28));
  state.vacationRequests = state.vacationRequests.filter((row) =>
    !ids.has(row.profileId) || row.endDate < today || row.startDate > after(date, 28));
  state.departmentLeads = state.departmentLeads.filter((row) =>
    row.departmentId !== team.id || row.date < today || row.date > after(date, 28));
  state.departmentLeadRotations = state.departmentLeadRotations.filter((row) =>
    row.departmentId !== team.id || row.effectiveStart < today);
  state.departmentLeadRotations.push({
    id: "tutorial-leads", departmentId: team.id, effectiveStart: today, pattern: Array(7).fill(actor.id)
  });
  state.publicHolidays = state.publicHolidays.filter((row) => row.date < today || row.date > after(date, 28));
  state.lowDayCredits = state.lowDayCredits.filter((row) => !ids.has(row.profileId));
  state.lowDayExpiryDays ||= 30;
  for (const field of ["lowDaysEnabled", "holidaySelectionEnabled", "holidayShiftOverridesEnabled",
    "holidayEntitlementsEnabled", "schedulePlacementEnabled", "eventsEnabled"]) state[field] = true;
  const context = {
    lessonId, teamId: team.id, teamName: team.name, teamIds: teams.map((item) => item.id),
    actorId: actor.id, actorName: actor.name, employeeId: employee.id, employeeName: employee.name,
    alternateId: alternate.id, alternateName: alternate.name,
    today, date, end, later: after(date, 14), nextDate: after(date, 1),
    expiryDays: state.lowDayExpiryDays, initialBalance: employee.remainingVacationDays
  };
  if (lessonId === "team-members") {
    employee.departmentIds = [];
    employee.departmentId = null;
  }
  context.crossStart = today.slice(0, 4) + "-12-30";
  context.crossEnd = String(Number(today.slice(0, 4)) + 1) + "-01-04";
  function pending(profileId = employee.id, remaining = null) {
    state.vacationRequests.push({
      id: "tutorial-request", profileId, startDate: date, endDate: end,
      reason: "Tutorial exercise", status: "pending", requestedAt: new Date().toISOString(),
      decidedBy: null, decidedAt: null, deductedDays: 0, deductedDaysByYear: {}, chargeYear: Number(today.slice(0,4))
    });
    if (remaining !== null) {
      const person = state.profiles.find((row) => row.id === profileId);
      person.remainingVacationDays = remaining;
      state.annualBalances.find((row) => row.profileId === profileId && row.year === person.annualBalanceYear).remaining = remaining;
    }
  }
  if (["annual-approve", "annual-reject", "event-review"].includes(lessonId)) pending();
  if (lessonId === "annual-years") {
    pending();
    Object.assign(state.vacationRequests.find((row) => row.id === "tutorial-request"), {
      startDate: context.crossStart, endDate: context.crossEnd, chargeYear: Number(today.slice(0,4))
    });
  }
  if (lessonId === "annual-balance") pending(employee.id, 0);
  if (lessonId === "annual-lead") pending(actor.id);
  if (lessonId === "annual-approved") {
    pending();
    Object.assign(state.vacationRequests.find((row) => row.id === "tutorial-request"), {
      status: "approved", deductedDays: 3, deductedDaysByYear: { [Number(date.slice(0, 4))]: 3 }
    });
    for (let offset = 0; offset < 3; offset++) {
      state.scheduleOverrides.push({
        id: "tutorial-annual-" + offset, profileId: employee.id, date: after(date, offset),
        statusId: "vacation", note: "Vacation request tutorial-request"
      });
    }
  }
  if (["low-earn", "low-annual"].includes(lessonId)) {
    state.scheduleOverrides.push({
      id: "tutorial-off", profileId: employee.id, date: today,
      statusId: lessonId === "low-annual" ? "vacation" : "weekend", note: ""
    });
  }
  if (lessonId === "low-annual") {
    state.vacationRequests.push({
      id: "tutorial-worked-annual", profileId: employee.id, startDate: today, endDate: today,
      reason: "Tutorial exercise", status: "approved", requestedAt: new Date().toISOString(),
      deductedDays: 1, deductedDaysByYear: { [Number(today.slice(0, 4))]: 1 }
    });
    state.scheduleOverrides.find((row) => row.id === "tutorial-off").note = "Vacation request tutorial-worked-annual";
  }
  function seedCredit(booked = false, overdue = false) {
    const workedDate = overdue ? after(today, -40) : today;
    const person = overdue ? alternate : employee;
    state.lowDayCredits.push({
      id: overdue ? "tutorial-expired" : "tutorial-credit", profileId: person.id,
      workedDate, dueDate: after(workedDate, state.lowDayExpiryDays), workedStatusId: "night",
      reason: "day_off", replacementDate: booked ? date : null,
      workedOverrideBefore: { id: "tutorial-previous", profileId: person.id, date: workedDate, statusId: "weekend", note: "" },
      priorOverride: null
    });
    state.scheduleOverrides = state.scheduleOverrides.filter((row) => row.profileId !== person.id || row.date !== workedDate);
    state.scheduleOverrides.push({ id: "tutorial-worked", profileId: person.id, date: workedDate, statusId: "night", note: "Tutorial worked day" });
    if (booked) state.scheduleOverrides.push({ id: "tutorial-replacement", profileId: person.id, date, statusId: "low_day", note: "Worked " + workedDate });
  }
  if (lessonId === "low-booking") seedCredit(true);
  if (lessonId === "low-reverse") seedCredit();
  if (lessonId === "low-alerts") { seedCredit(); seedCredit(false, true); }
  if (["holiday-work", "holiday-alerts"].includes(lessonId)) {
    state.publicHolidays.push({
      id: "tutorial-holiday", batchId: "tutorial-holiday-batch", date: lessonId === "holiday-work" ? today : date,
      name: "Tutorial Public Holiday", dayOff: true, departmentIds: [team.id], organizationWide: false, profileIds: [employee.id]
    });
  }
  if (["rotation-future-keep", "rotation-future-onward"].includes(lessonId)) {
    state.rotationVersions.push({
      id: "tutorial-future-rotation", profileId: employee.id, effectiveStart: context.later,
      pattern: ["morning", "night", "night", "night", "night", "weekend", "weekend"]
    });
  }
  if (["event-edit", "event-review"].includes(lessonId)) {
    state.scheduleEvents.push({
      id: "tutorial-event", title: "Tutorial Championship", startsOn: date, endsOn: end,
      departmentIds: [team.id], organizationWide: false, editable: true
    });
  }
  if (lessonId.startsWith("admin-")) {
    account.role="admin";
    state.userRoles.find(r=>r.userId===actor.userId).role="admin";
    context.admin=true;
  }
  if(lessonId==="special-review" || lessonId==="special-reject") {
    const type=state.specialLeave.types.find(t=>t.active);
    state.specialLeave.requests.push({id:"tutorial-special",profileId:employee.id,typeId:type.id,typeLabel:type.label,statusId:type.statusId,startDate:date,endDate:after(date,6),note:"Tutorial agreement",status:"pending",requestedAt:new Date().toISOString()});
  }
  context.specialTypeId=state.specialLeave.types.find(t=>t.active)?.id;
  prepareTimeOffPractice(state,context);
  return context;
}
