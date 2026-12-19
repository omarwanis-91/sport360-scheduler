import {saveDemoDailyChanges} from './dailyChanges.mjs';
import {staffingShifts,validateStaffingRules,staffingCoverage,weekdayDate} from "./staffing.mjs";
import {renderStaffingWarnings,renderStaffingDateMarkers,renderStaffingSettings} from "./staffingView.mjs";
import {applyDemoTimeOff} from "./timeOff.mjs";
import {createTimeOffUI} from "./timeOffView.mjs";
import { countries, countryEligible, countryFlag, countryLabel } from "./countries.mjs";
import { seedState } from "./data.js";
import { appConfig } from "./config.js";
import {activeSpecialLeaveTypes,isSpecialLeave,specialLeavePreview,addDemoSpecialType,removeDemoSpecialType,submitDemoSpecialLeave,decideDemoSpecialLeave} from "./specialLeave.mjs";
import {renderSpecialSettings,renderSpecialRequests,renderSpecialForm,renderSpecialDetail,renderSpecialImpact} from "./specialLeaveView.mjs";
import { createSupabaseStore } from "./supabaseStore.js";
import { annualYear, annualCharges, annualBalanceImpact, deductDemoAnnual, propagateDemoAnnualCarry } from "./annualBalances.mjs";
import { assignableDepartments, derivedProfileTitle, isDepartmentContainer, profileSchedulePlacement, profileScheduleTeamIds, profileTeamIds } from "./profileStructure.mjs";
import { analyticsRange, analyticsTrackingStart, resolveAnalyticsDays, aggregateAnalytics, analyticsCsv, analyticsPeople } from "./analyticsLogic.mjs";
import { availableReplacementDates, bookDemoLowDay, cairoDate, canConfirmWorkedDay, clearDemoWorkedDay, confirmDemoLowDay, holidayAllocation, lowDayStatus, saveDemoHoliday, saveDemoHolidaySelection, workedDayCredit } from "./lowDays.mjs";
import { renderAnalyticsDashboard, bindAnalyticsProbe } from "./analyticsView.mjs";
import {
  addDays as addDaysLogic,
  annualEligibleDates as annualEligibleDatesLogic,
  byId,
  holidayAppliesToProfile,
  dateDiff as dateDiffLogic,
  datesBetween as datesBetweenLogic,
  departmentLeadForDate as departmentLeadForDateLogic,
  latestRotationForProfile as latestRotationForProfileLogic,
  isAnnualEligibleSchedule,
  isoWeekInfo,
  weeklyLeadPattern as weeklyLeadPatternLogic,
  activeRotation as activeRotationLogic,
  rotationRangeSnapshot,
  rotationLeadTeamIds,
  applyRotationDrafts,
  rotationFutureVersions,
  normalizeWeekPattern as normalizeWeekPatternLogic,
  parseDate as parseDateLogic,
  publicHolidayForProfile,
  roleForProfile as roleForProfileLogic,
  sanitizeRotationPattern as sanitizeRotationPatternLogic,
  scheduleFor as scheduleForLogic,
  toIso as toIsoLogic,
  weekdayIndex as weekdayIndexLogic,
  workdayCount as workdayCountLogic
} from "./scheduleLogic.mjs";

const storageKey = "sport360-scheduler-state";
const todayIso = toIso(new Date());

const icons = {
  scheduler: '<svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M8 2v4M16 2v4M3 10h18"/></svg>',
  requests: '<svg viewBox="0 0 24 24"><path d="M7 11h10M7 15h6"/><path d="M5 4h14v16H5z"/><path d="m9 7 1.5 1.5L14 5"/></svg>',
  people: '<svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-8 0v2"/><circle cx="12" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  departments: '<svg viewBox="0 0 24 24"><path d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6"/></svg>',
  rotations: '<svg viewBox="0 0 24 24"><path d="M17 1l4 4-4 4"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><path d="M7 23l-4-4 4-4"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/></svg>',
  activity: '<svg viewBox="0 0 24 24"><path d="M3 12h4l3-8 4 16 3-8h4"/></svg>',
  settings: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06A1.7 1.7 0 0 0 15 19.4a1.7 1.7 0 0 0-1 .6V20a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-.6 1.7 1.7 0 0 0-1.88.34l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-.6-1H4a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 .6-1 1.7 1.7 0 0 0-.34-1.88l-.06-.06A2 2 0 1 1 7.13 4.2l.06.06A1.7 1.7 0 0 0 9 4.6a1.7 1.7 0 0 0 1-.6V4a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 .6 1.7 1.7 0 0 0 1.88-.34l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06A1.7 1.7 0 0 0 19.4 9c.22.35.43.68.6 1H20a2 2 0 1 1 0 4h-.1c-.17.32-.38.65-.6 1Z"/></svg>',
  upload: '<svg viewBox="0 0 24 24"><path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M20 16v4H4v-4"/></svg>',
  sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"/></svg>',
  moon: '<svg viewBox="0 0 24 24"><path d="M21 13.2A8.5 8.5 0 1 1 10.8 3a6.5 6.5 0 0 0 10.2 10.2Z"/></svg>',
  midday: '<svg viewBox="0 0 24 24"><path d="M12 3v3M12 18v3M4.5 12h3M16.5 12h3"/><circle cx="12" cy="12" r="4"/><path d="M5 19 19 5"/></svg>',
  weekend: '<svg viewBox="0 0 24 24"><path d="M7 8h10v10H7z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/></svg>',
  eye: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/></svg>',
  eyeOff: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.9 5.2A10.8 10.8 0 0 1 12 5c5.5 0 9 7 9 7a14 14 0 0 1-2.6 3.6M6.2 6.2C4.2 8 3 12 3 12s3.5 7 9 7a9 9 0 0 0 4-.9"/></svg>',
  vacation: '<svg viewBox="0 0 24 24"><path d="M3 20h18M5 20c3-6 9-9 14-10"/><path d="M7 12c2-5 5-8 8-9 1 3 0 7-3 10"/></svg>',
  sick: '<svg viewBox="0 0 24 24"><path d="M10 4h4v6h6v4h-6v6h-4v-6H4v-4h6z"/></svg>',
  ground: '<svg viewBox="0 0 24 24"><path d="M12 21s7-4.4 7-11a7 7 0 1 0-14 0c0 6.6 7 11 7 11Z"/><circle cx="12" cy="10" r="2"/></svg>',
  plus: '<svg viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
  chevron: '<svg viewBox="0 0 24 24"><path d="m9 18 6-6-6-6"/></svg>',
  close: '<svg viewBox="0 0 24 24"><path d="M18 6 6 18M6 6l12 12"/></svg>',
  minus: '<svg viewBox="0 0 24 24"><path d="M5 12h14"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V3H3v13h5"/></svg>',
  paste: '<svg viewBox="0 0 24 24"><path d="M8 4H5v17h14V4h-3"/><rect x="8" y="2" width="8" height="5" rx="1"/><path d="M8 12h8M8 16h6"/></svg>',
  lead: '<svg viewBox="0 0 24 24"><path d="m12 3 2.7 5.47 6.03.88-4.36 4.25 1.03 6-5.4-2.84-5.4 2.84 1.03-6-4.36-4.25 6.03-.88Z"/></svg>',
  google: '<svg viewBox="0 0 24 24"><path fill="#4285F4" d="M21.6 12.2c0-.7-.1-1.4-.2-2H12v3.8h5.4a4.6 4.6 0 0 1-2 3v2.5h3.2c1.9-1.8 3-4.3 3-7.3Z"/><path fill="#34A853" d="M12 22c2.7 0 5-.9 6.6-2.5L15.4 17c-.9.6-2 1-3.4 1a5.8 5.8 0 0 1-5.5-4H3.2v2.6A10 10 0 0 0 12 22Z"/><path fill="#FBBC05" d="M6.5 14a6 6 0 0 1 0-4V7.4H3.2a10 10 0 0 0 0 9.2L6.5 14Z"/><path fill="#EA4335" d="M12 6c1.6 0 3 .5 4.1 1.6L19 4.7A9.7 9.7 0 0 0 3.2 7.4L6.5 10A5.8 5.8 0 0 1 12 6Z"/></svg>'
};

for (const key of Object.keys(icons)) {
  icons[key] = icons[key].replace("<svg ", '<svg aria-hidden="true" focusable="false" ');
}

const statusIcons = {
  morning: icons.sun,
  night: icons.moon,
  midday: icons.midday,
  weekend: icons.weekend,
  vacation: icons.vacation,
  sick: icons.sick,
  ground: icons.ground,
  low_day: icons.weekend,
  public_holiday: icons.scheduler,
  special_marriage: icons.scheduler, special_maternity: icons.scheduler, special_paternity: icons.scheduler
};

const weekDays = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const defaultWeekPattern = ["morning", "morning", "morning", "morning", "morning", "weekend", "weekend"];
const rotationStatusIds = ["morning", "midday", "night", "weekend"];
const exceptionStatusIds = ["vacation", "sick", "ground"];
const manualExceptionStatusIds = ["sick", "ground"];
const seniorityLevels = [
  ["manager", "Manager"],
  ["lead", "Lead"],
  ["artist", "Artist"]
];

let timeOffUI;
let dataStore;
let state = structuredClone(seedState);
let coverageTargets = loadCoverageTargets();
let rotationPresets = loadRotationPresets();
const ui = {
  activeView: "scheduler",
  selectedDepartmentId: state.departments[0]?.id,
  peopleDepartmentId: "all",
  peopleView: "default",
  teamTab: "hierarchy",
  teamDepartmentsOpen: false,
  teamTabAnimate: false,
  collapsedTeamDepartmentIds: [],
  teamTreeCollapsed: false,
  hierarchyDragProfileId: null,
  hierarchySuppressClickUntil: 0,
  departmentView: "tiles",
  departmentFocusId: state.departments[0]?.id,
  expandedDepartmentIds: [],
  rangeDays: appConfig.defaultScheduleDays,
  startDate: todayIso,
  calendarMonth: todayIso.slice(0, 7),
  myProfileTab: "schedule",
  profileViewId: null,
  requestFilter: "pending",
  requestsTab: "annual",
  specialFilter: "pending",
  specialPerson: "",
  specialTypeDraft: "",
  activityType: "all",
  activitySearch: "",
  hierarchyDepartmentIds: state.departments.map((department) => department.id),
  rotationLeadDraftPattern: null,
  rotationLeadEffectiveStart: todayIso,
  rotationEffectiveEnd: null,
  rotationClipboard: null,
  rotationDrafts: [],
  rotationDraftsOwner: null,
  schedulerEditMode: false,
  schedulerSort: "name-asc",
  hideDayOffTypes: false,
  hideOverrideEffects: false,
  lowDayPerson: "",
  holidaySelection: null,
  schedulerLeadDrafts: [],
  pendingPhotoFile: null,
  pendingPhotoDataUrl: "",
  pendingOnboardingPhotoFile: null,
  pendingOnboardingPhotoDataUrl: "",
  editingPendingOnboarding: false,
  drawer: null,
  loading: true,
  authMode: "sign-in",
  pendingSignupEmail: "",
  error: "",
  notice: "",
  noticeKind: "info",
  rolePreview: null,
  analytics: { month:todayIso.slice(0,7), period:"month", customMonths:null, includeEarlier:false, departmentId:"all", hierarchy:"all",
    key:"", status:"idle", snapshot:null, days:null, model:null, error:"", token:0, sort:{key:"name",direction:"asc"} },
  rolePreviewDraftRole: "lead",
  rolePreviewDraftDepartmentId: "",
  settingsTab: "schedule",
  lowDayExpiryDraft: null,
  staffingDepartmentId: "", staffingDraft: null, staffingFrom: todayIso, staffingThrough: addDays(todayIso,29),
  mutation: { key: "", status: "idle", message: "" }
};

const noticeQueue = [];
let nextNoticeId = 0;

function notify(message, kind = "info") {
  if (!(dataStore?.mode === "supabase" && (!dataStore.session || ui.authMode !== "sign-in"))) {
    const id = ++nextNoticeId;
    noticeQueue.unshift({ id, message, kind, entered:false });
    noticeQueue.splice(4);
    setTimeout(() => dismissQueuedNotice(id), kind === "error" ? 8000 : 6000);
    ui.notice = "";
    render();
    return;
  }
  ui.notice = message;
  ui.noticeKind = kind;
  render();
}

function dismissQueuedNotice(id) {
  const index = noticeQueue.findIndex((notice) => notice.id === id);
  if (index < 0) return;
  noticeQueue.splice(index, 1);
  const item = document.querySelector(`[data-success-notice="${id}"]`);
  if (!item) return;
  item.classList.add("is-dismissing");
  setTimeout(() => item.remove(), 220);
}

function isMutationPending() {
  return ui.mutation.status === "pending";
}

function blockRolePreviewMutation() {
  if (!isRolePreviewActive()) return false;
  notify("Role Preview is read-only. Exit preview to make changes.", "warning");
  return true;
}

async function runMutation(key, messages, action) {
  if (isMutationPending()) return { ok: false };
  if (blockRolePreviewMutation()) return { ok: false };
  if (dataStore?.mode === "supabase" && !navigator.onLine) {
    notify("You appear to be offline. Reconnect, then try again.", "error");
    return { ok: false };
  }
  ui.mutation = { key, status: "pending", message: messages.pending };
  ui.notice = messages.pending;
  ui.noticeKind = "info";
  render();
  try {
    const result = await action();
    let success = typeof messages.success === "function" ? messages.success(result) : messages.success;
    if (state.lowDaysEnabled && dataStore.mode === "supabase" && isLead()
      && ["profile-save", "profile-remove-department", "department-members"].includes(key)) {
      try {
        const [calendar, schedulerTools] = await Promise.all([
          dataStore.loadLowDayCalendar(false),
          state.eventsEnabled ? dataStore.loadSchedulerTools() : null
        ]);
        Object.assign(state, calendar, schedulerTools);
      } catch {
        success += " Reload to refresh calendar tools for the updated team.";
      }
    }
    invalidateAnalytics();
    ui.mutation = { key, status: "success", message: success };
    notify(success, "success");
    return { ok: true, result };
  } catch (error) {
    const message = error.message || messages.failure;
    ui.mutation = { key, status: "error", message };
    notify(message, "error");
    return { ok: false, error };
  }
}

function normalizeHierarchyLevel(level) {
  return level === "manager" || level === "lead" ? level : "artist";
}

function hierarchyLevelLabel(level) {
  return seniorityLevels.find(([id]) => id === normalizeHierarchyLevel(level))?.[1] || "Artist";
}

function displayStatusLabel(status) {
  if (!status) return "";
  return status.id === "vacation" ? "Annual" : status.label;
}

function displayScheduleSource(source) {
  return /^Vacation request$/i.test(source || "") ? "Annual request" : source;
}

function displayScheduleNote(note = "") {
  if (/^Special leave request\s+\S+$/i.test(note)) return "Special Leave request";
  const internalRequest = note.match(/^(?:Vacation|Annual) request\s+(\S+)$/i)?.[1];
  const isId = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(internalRequest || "");
  return escapeHtml(isId || (internalRequest && byId(state.vacationRequests, internalRequest))
    ? "Annual request" : note.replace(/^Vacation request\b/i, "Annual request"));
}

function normalizeStateForUi() {
  state.rotationRanges||=[];
  state.timeOff ||= {enabled:false};
  state.specialLeave ||= {enabled:false,types:[],requests:[]};
  state.onboardingSubmissions ||= [];
  const annualStatus = byId(state.statuses, "vacation");
  if (annualStatus) {
    annualStatus.label = "Annual";
    annualStatus.color = "#7edc98";
  }
}

function loadState() {
  const stored = localStorage.getItem(storageKey);
  return stored ? JSON.parse(stored) : structuredClone(seedState);
}

function loadCoverageTargets() {
  const stored = localStorage.getItem("sport360-coverage-targets");
  return stored ? JSON.parse(stored) : {};
}

function saveCoverageTargets() {
  localStorage.setItem("sport360-coverage-targets", JSON.stringify(coverageTargets));
}

function loadRotationPresets() {
  const stored = localStorage.getItem("sport360-rotation-presets");
  return stored ? JSON.parse(stored).map((preset) => ({ ...preset, pattern: sanitizeRotationPattern(preset.pattern) })) : [];
}

function saveRotationPresets() {
  localStorage.setItem("sport360-rotation-presets", JSON.stringify(rotationPresets));
}

function rotationStatuses() {
  return rotationStatusIds.map((id) => byId(state.statuses, id)).filter(Boolean);
}

function exceptionStatuses() {
  return exceptionStatusIds.map((id) => byId(state.statuses, id)).filter(Boolean);
}

function manualExceptionStatuses() {
  return manualExceptionStatusIds.map((id) => byId(state.statuses, id)).filter(Boolean);
}

function dailyStatusGroups() {
  return [
    { label: "Rotation shifts", statuses: rotationStatuses() },
    { label: "Daily exceptions", statuses: manualExceptionStatuses() }
  ];
}

function sanitizeRotationPattern(pattern) {
  return sanitizeRotationPatternLogic(pattern, rotationStatusIds, defaultWeekPattern);
}

async function saveState() {
  await dataStore.persist(state);
}

function syncHierarchyDepartmentSelection() {
  const departmentIds = visibleDepartments().map((department) => department.id);
  const valid = new Set(departmentIds);
  const selected = (ui.hierarchyDepartmentIds || []).filter((departmentId) => valid.has(departmentId));
  ui.hierarchyDepartmentIds = selected.length ? selected : departmentIds;
}

async function resetDemo() {
  if (blockRolePreviewMutation()) return;
  await dataStore.reset();
  location.reload();
}

function makeId(prefix) {
  if (dataStore?.mode === "supabase" && crypto.randomUUID) return crypto.randomUUID();
  return `${prefix}-${Math.random().toString(36).slice(2, 8)}`;
}

function parseDate(iso) {
  return parseDateLogic(iso);
}

function toIso(date) {
  return toIsoLogic(date);
}

function addDays(iso, amount) {
  return addDaysLogic(iso, amount);
}

function addMonths(monthIso, amount) {
  const [year, month] = monthIso.split("-").map(Number);
  return toIso(new Date(year, month - 1 + amount, 1)).slice(0, 7);
}

function dateDiff(startIso, endIso) {
  return dateDiffLogic(startIso, endIso);
}

function weekdayIndex(iso) {
  return weekdayIndexLogic(iso);
}

function formatDay(iso) {
  return parseDate(iso).toLocaleDateString("en-US", { weekday: "short" });
}

function formatDate(iso) {
  return parseDate(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
}

function formatMonthYear(iso) {
  return parseDate(iso).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

function datesInRange() {
  return Array.from({ length: ui.rangeDays }, (_, index) => addDays(ui.startDate, index));
}

function schedulerRangeClass() {
  if (ui.rangeDays >= 30) return "range-month";
  if (ui.rangeDays >= 14) return "range-two-weeks";
  return "range-week";
}

function zoomScheduleRange(direction) {
  const ranges = [7, 14, 30];
  const currentIndex = Math.max(0, ranges.indexOf(ui.rangeDays));
  const nextIndex = Math.min(ranges.length - 1, Math.max(0, currentIndex + direction));
  ui.rangeDays = ranges[nextIndex];
}

function schedulerMonthLabel(dates) {
  const first = dates[0];
  const last = dates[dates.length - 1];
  if (!first || !last) return "";
  const firstLabel = formatMonthYear(first);
  const lastLabel = formatMonthYear(last);
  return firstLabel === lastLabel ? firstLabel : `${firstLabel} - ${lastLabel}`;
}

function monthStart(iso) {
  return `${iso.slice(0, 7)}-01`;
}

function isWeekStart(date) {
  return weekdayIndex(date) === 0;
}

function leadForWeekday(departmentId, weekday) {
  if (ui.rotationLeadDraftPattern && departmentId === ui.selectedDepartmentId) {
    return byId(state.profiles, rotationLeadPatternDraft(departmentId)[weekday]);
  }
  return byId(state.profiles, weeklyLeadPattern(state.departmentLeadRotations, departmentId, ui.rotationLeadEffectiveStart)[weekday]);
}

function leadForProfileWeekday(profile, departmentId, weekday) {
  return departmentScopeIds(departmentId)
    .filter((id) => profileBelongsToDepartment(profile, id))
    .map((id) => leadForWeekday(id, weekday))
    .find((lead) => lead?.id === profile.id);
}

function departmentLabel(department) {
  return department?.name || "";
}

function departmentOptions(selectedId, { excludeId = "", includeNone = false, noneLabel = "Top-level department", teamNames = false } = {}) {
  return `
    ${includeNone ? `<option value="" ${selectedId ? "" : "selected"}>${noneLabel}</option>` : ""}
    ${visibleDepartments()
      .filter((department) => department.id !== excludeId)
      .map((department) => `<option value="${department.id}" ${department.id === selectedId ? "selected" : ""}>${teamNames ? `${department.name} team` : departmentLabel(department)}</option>`)
      .join("")}
  `;
}

function orderedDepartments() {
  const departments = visibleDepartments();
  const visibleIds = new Set(departments.map((department) => department.id));
  const byParent = new Map();
  departments.forEach((department) => {
    const parentId = visibleIds.has(department.parentDepartmentId) ? department.parentDepartmentId : "";
    if (!byParent.has(parentId)) byParent.set(parentId, []);
    byParent.get(parentId).push(department);
  });
  const sorted = (items = []) => [...items].sort((a, b) => a.name.localeCompare(b.name));
  const output = [];
  const visit = (department, depth = 0) => {
    output.push({ department, depth });
    sorted(byParent.get(department.id)).forEach((child) => visit(child, depth + 1));
  };
  sorted(byParent.get("")).forEach((department) => visit(department));
  return output;
}

function childDepartmentsOf(departmentId) {
  return state.departments.filter((department) => department.parentDepartmentId === departmentId);
}

function descendantDepartmentIds(departmentId) {
  const descendants = [];
  const visit = (parentId) => {
    childDepartmentsOf(parentId).forEach((child) => {
      descendants.push(child.id);
      visit(child.id);
    });
  };
  visit(departmentId);
  return descendants;
}

function departmentScopeIds(departmentId) {
  return [departmentId, ...descendantDepartmentIds(departmentId)].filter(Boolean);
}

function datesBetween(startIso, endIso) {
  return datesBetweenLogic(startIso, endIso);
}

function currentUser() {
  return byId(state.users, state.currentUserId);
}

function canStartRolePreview() {
  const user = currentUser();
  if (user?.role === "admin") return true;
  const profile = byId(state.profiles, user?.profileId);
  return user?.role === "lead" && profile?.seniorityLevel === "manager" && profileTeamIds(state, profile).length > 0
    && (dataStore?.mode === "demo" || Array.isArray(state.managerPreviewProfiles));
}

function isRolePreviewActive() {
  return Boolean(ui.rolePreview?.active && canStartRolePreview());
}

function effectiveRole() {
  return isRolePreviewActive() ? ui.rolePreview.role : currentUser()?.role;
}

function currentProfile() {
  if (isRolePreviewActive()) return byId(state.profiles, ui.rolePreview.profileId);
  return byId(state.profiles, currentUser()?.profileId);
}

function roleForProfile(profile) {
  if (isRolePreviewActive() && profile?.id === currentProfile()?.id) return effectiveRole();
  return roleForProfileLogic(state, profile);
}

function profileDepartmentIds(profile) {
  return [profile?.departmentId, ...(profile?.departmentIds || [])]
    .filter((departmentId, index, values) => departmentId && values.indexOf(departmentId) === index);
}

function profileDepartmentNames(profile) {
  return profileTeamIds(state,profile).filter((id) => !isRolePreviewActive() || ui.rolePreview.departmentIds.includes(id))
    .map((id) => byId(state.departments, id)?.name).filter(Boolean);
}

function directlySharesDepartment(firstProfile, secondProfile) {
  const secondDepartmentIds = new Set(profileDepartmentIds(secondProfile));
  return profileDepartmentIds(firstProfile).some((departmentId) => secondDepartmentIds.has(departmentId));
}

function visibleDepartments() {
  if (isRolePreviewActive()) {
    return state.departments.filter((department) => ui.rolePreview.departmentIds.includes(department.id));
  }
  if (isAdmin()) return state.departments;
  const allowed = new Set(profileDepartmentIds(currentProfile()));
  return state.departments.filter((department) => allowed.has(department.id));
}

function canViewProfile(profile) {
  if (!profile) return false;
  if (isRolePreviewActive()) {
    return profile.id === currentProfile()?.id || profileDepartmentIds(profile).some((id) => ui.rolePreview.departmentIds.includes(id));
  }
  if (isAdmin() || profile.id === currentProfile()?.id) return true;
  if (isTeamManager() && profileTeamIds(state,profile).length === 0) return true;
  return directlySharesDepartment(currentProfile(), profile);
}

function visibleProfiles() {
  return state.profiles.filter(canViewProfile);
}

function profileBelongsToDepartment(profile, departmentId) {
  const scope = new Set(departmentScopeIds(departmentId));
  return profileDepartmentIds(profile).some((id) => scope.has(id));
}

function selectedHierarchyDepartments() {
  const selected = new Set(ui.hierarchyDepartmentIds || []);
  return visibleDepartments().filter((department) => selected.has(department.id));
}

function hierarchyProfilesForDepartment(departmentId) {
  return visibleProfiles().filter((profile) => isAdmin()
    ? profileBelongsToDepartment(profile, departmentId)
    : profileDepartmentIds(profile).includes(departmentId));
}

function departmentProfiles() {
  return visibleProfiles().filter((profile) => isAdmin()
    ? profileBelongsToDepartment(profile, ui.selectedDepartmentId)
    : profileDepartmentIds(profile).includes(ui.selectedDepartmentId));
}

function schedulerProfiles() {
  const scope=new Set([ui.selectedDepartmentId,...descendantDepartmentIds(ui.selectedDepartmentId)]);
  return departmentProfiles().filter(profile=>profileScheduleTeamIds(state,profile).some(id=>scope.has(id)));
}

function canEditPast() {
  return effectiveRole() === "admin";
}

function isAdmin() {
  return effectiveRole() === "admin";
}

function isLead() {
  return effectiveRole() === "lead";
}

function canManageSystemSettings() {
  return isAdmin();
}

function canManageProfiles() {
  return isAdmin();
}

function canManageDepartments() {
  return isAdmin();
}

function canManageDepartment(departmentId) {
  if (isAdmin()) return true;
  if (!isLead()) return false;
  if (isRolePreviewActive()) return departmentId === ui.rolePreview.departmentId;
  return profileDepartmentIds(currentProfile()).includes(departmentId);
}

function canManageProfileDepartment(profile) {
  return profileDepartmentIds(profile).some((departmentId) => canManageDepartment(departmentId));
}

function canManageDepartmentMembers(departmentId) {
  return !isDepartmentContainer(state,departmentId) && (isAdmin() || (isTeamManager() && canManageDepartment(departmentId)));
}

function isTeamManager() {
  return isLead() && currentProfile()?.seniorityLevel === "manager" && profileTeamIds(state,currentProfile()).length > 0;
}

function canEditProfileTeams(profile) {
  return isAdmin() || (roleForProfile(profile)!=="admin" && isTeamManager() && (dataStore?.mode === "supabase" ? profile?.structurePermissions?.teams === true : profileTeamIds(state,profile).length === 0 || directlySharesDepartment(currentProfile(),profile)));
}

function managedDepartmentForProfile(profile) {
  return profileDepartmentIds(profile).find((departmentId) => canManageDepartmentMembers(departmentId)) || "";
}

function canEditHierarchy(profile) {
  return isAdmin() || (roleForProfile(profile)!=="admin" && isTeamManager() && (dataStore?.mode === "supabase" ? profile?.structurePermissions?.position === true : profileTeamIds(state,profile).every(id=>profileTeamIds(state,currentProfile()).includes(id))));
}

function canEditProfile(profile) {
  return canManageProfiles() || currentProfile()?.id === profile?.id || canEditProfileTeams(profile);
}

function canRequestVacationFor(profile) {
  if (!profile) return false;
  if(timeOffUI?.enabled()&&isLead()&&canManageProfileDepartment(profile))return true;
  return isAdmin() || currentProfile()?.id === profile.id;
}

function requestableProfiles() {
  return state.profiles.filter(canRequestVacationFor);
}

function visibleVacationRequests() {
  return state.vacationRequests.filter((request) => {
    const profile = byId(state.profiles, request.profileId);
    if (!profile) return false;
    return isAdmin() || canManageProfileDepartment(profile) || currentProfile()?.id === profile.id;
  });
}

function vacationRequestsForProfile(profileId) {
  return visibleVacationRequests()
    .filter((request) => request.profileId === profileId)
    .sort((a, b) => b.startDate.localeCompare(a.startDate));
}

function vacationRequestForDate(profileId, date, status = "pending") {
  return state.vacationRequests.find((request) =>
    request.profileId === profileId
    && request.status === status
    && request.startDate <= date
    && request.endDate >= date
  );
}

function isPastDate(iso) {
  return parseDate(iso) < parseDate(todayIso);
}

function editableDate(iso) {
  return canEditPast() || !isPastDate(iso);
}

function activeRotation(profileId,dateIso) { return activeRotationLogic(state.rotationVersions,profileId,dateIso,state.rotationRanges); }
function weeklyLeadPattern(rotations,departmentId,dateIso) {
  return weeklyLeadPatternLogic(rotations,departmentId,dateIso,rotations===ui.rotationPreview?.departmentLeadRotations?ui.rotationPreview.rotationRanges:state.rotationRanges,state);
}

function leadCandidates(departmentId) {
  return visibleProfiles().filter((profile) => isAdmin()
    ? profileBelongsToDepartment(profile, departmentId)
    : profileDepartmentIds(profile).includes(departmentId));
}

function latestLeadRotation(departmentId) {
  return (state.departmentLeadRotations || [])
    .filter((rotation) => rotation.departmentId === departmentId)
    .sort((a, b) => b.effectiveStart.localeCompare(a.effectiveStart))[0];
}

function currentLeadPattern(departmentId) {
  return weeklyLeadPattern(state.departmentLeadRotations, departmentId, ui.rotationLeadEffectiveStart || todayIso);
}

function rotationLeadPatternDraft(departmentId) {
  if (!ui.rotationLeadDraftPattern) ui.rotationLeadDraftPattern = currentLeadPattern(departmentId);
  return ui.rotationLeadDraftPattern;
}

function schedulerLeadDraftForDate(departmentId, dateIso) {
  return ui.schedulerLeadDrafts.find((item) => item.departmentId === departmentId && item.date === dateIso);
}

function departmentLeadForDate(departmentId, dateIso) {
  const staged = ui.schedulerEditMode
    ? schedulerLeadDraftForDate(departmentId, dateIso)
    : null;
  if (staged) {
    if (!staged.profileId) return departmentLeadForDateLogic(state, departmentId, dateIso, { useDailyOverride: false });
    const profile = byId(state.profiles, staged.profileId);
    return {
      profile,
      source: "Staged edit",
      rotation: null,
      override: staged
    };
  }
  return departmentLeadForDateLogic(state, departmentId, dateIso);
}

function dailyLeadOverrideForDate(departmentId, dateIso) {
  return state.departmentLeads.find((item) => item.departmentId === departmentId && item.date === dateIso);
}

function isScheduleLeadAvailable(schedule) {
  return schedule?.kind === "working" && schedule.id !== "ground";
}

function leadAvailabilityForDepartmentDate(departmentId, dateIso) {
  const lead = departmentLeadForDate(departmentId, dateIso);
  const schedule = lead.profile ? scheduleFor(lead.profile.id, dateIso) : null;
  const available = Boolean(lead.profile && isScheduleLeadAvailable(schedule));
  const holiday = holidayForDepartment(departmentId, dateIso);
  const closed = holiday?.dayOff && visibleProfiles()
    .filter((profile) => profileBelongsToDepartment(profile, departmentId))
    .every((profile) => publicHolidayForProfile(state, profile.id, dateIso) && scheduleFor(profile.id, dateIso).kind !== "working");
  return {
    ...lead,
    department: byId(state.departments, departmentId),
    schedule,
    available,
    missing: !available && !closed
  };
}

function leadAvailabilityForScopeDate(departmentId, dateIso) {
  return departmentScopeIds(departmentId)
    .map((id) => leadAvailabilityForDepartmentDate(id, dateIso))
    .filter((lead) =>
      childDepartmentsOf(lead.department?.id).length === 0
      || state.profiles.some((profile) => profileDepartmentIds(profile).includes(lead.department?.id))
      || Boolean(lead.override)
    );
}

function assignedLeadDatesForProfile(profileId, dates) {
  const profile = byId(state.profiles, profileId);
  const departments = visibleDepartments().filter((team) =>
    canManageDepartment(team.id) && profileBelongsToDepartment(profile, team.id));
  return departments.flatMap(({ id: departmentId }) => dates.map((date) => {
    const lead = departmentLeadForDate(departmentId, date);
    return lead.profile?.id === profileId && isScheduleLeadAvailable(scheduleFor(profileId, date)) ? { departmentId, date } : null;
  }).filter(Boolean));
}

function availableLeadCandidates(departmentId, dateIso, excludeProfileId = "") {
  return leadCandidates(departmentId).filter((profile) =>
    profile.id !== excludeProfileId && isScheduleLeadAvailable(scheduleFor(profile.id, dateIso))
  );
}

function missingLeadInfo(departmentId, dateIso) {
  const unavailable = leadAvailabilityForScopeDate(departmentId, dateIso).filter((lead) => lead.missing);
  return {
    missing: unavailable.length > 0,
    items: unavailable,
    label: unavailable.length === 1
      ? "Lead missing"
      : unavailable.length > 1 ? `${unavailable.length} leads missing` : ""
  };
}

function openLeadReplacement(assignments, returnDrawer = null) {
  const unique = new Map(assignments.map((entry) => [`${entry.departmentId}/${entry.date}`, entry]));
  const [next, ...remaining] = [...unique.values()].filter(({ departmentId, date }) =>
    canManageDepartment(departmentId) && editableDate(date) && leadAvailabilityForDepartmentDate(departmentId, date).missing);
  ui.drawer = next ? { type: "lead", ...next, replacement: true, assignments:[next,...remaining], choices:{}, returnDrawer } : returnDrawer;
}

function stageDailyLead(departmentId, date, profileId) {
  const existing = dailyLeadOverrideForDate(departmentId, date);
  ui.schedulerLeadDrafts = ui.schedulerLeadDrafts.filter((row) => row.departmentId !== departmentId || row.date !== date);
  if (profileId !== (existing?.profileId || "")) ui.schedulerLeadDrafts.push({ departmentId, date, profileId });
}

function departmentLeadsForDate(departmentId, dateIso) {
  return leadAvailabilityForScopeDate(departmentId, dateIso).filter((lead) => lead.profile && lead.available);
}

function leadForProfileDate(profile, departmentId, dateIso) {
  return leadAvailabilityForScopeDate(departmentId, dateIso)
    .filter((lead) => profileBelongsToDepartment(profile, lead.department?.id))
    .find((lead) => lead?.profile?.id === profile.id && lead.available);
}

function leadForProfileAcrossDepartments(profile, dateIso) {
  return state.departments
    .filter((department) => profileBelongsToDepartment(profile, department.id))
    .map((department) => leadForProfileDate(profile, department.id, dateIso))
    .find(Boolean);
}

function shiftPresentation(profile, dateIso, departmentId = "") {
  const schedule = scheduleFor(profile.id, dateIso);
  const lead = departmentId
    ? leadForProfileDate(profile, departmentId, dateIso)
    : leadForProfileAcrossDepartments(profile, dateIso);
  const isLeadShift = Boolean(lead);
  return {
    schedule,
    isLeadShift,
    visualId: isLeadShift ? "lead" : schedule.id,
    icon: isLeadShift ? icons.lead : statusIcons[schedule.id] || icons.scheduler,
    label: isLeadShift ? "Lead" : schedule.holidayName || displayStatusLabel(schedule),
    source: isLeadShift ? "Department lead" : displayScheduleSource(schedule.source)
  };
}

function pendingAnnualForWorkingDate(profileId, dateIso, schedule = scheduleFor(profileId, dateIso)) {
  if (!isAnnualEligibleSchedule(schedule)) return null;
  if(timeOffUI?.enabled()){
    const request=state.timeOff.requests.find(r=>r.profileId===profileId&&r.days.some(d=>d.date===dateIso&&d.status==='pending'));
    if(request)return {...request,timeOff:true,startDate:request.days[0].date,endDate:request.days.at(-1).date};
  }
  return vacationRequestForDate(profileId, dateIso, "pending");
}

function scheduleFor(profileId, dateIso) {
  const schedule = scheduleForLogic(state, profileId, dateIso);
  if(isSpecialLeave(schedule.id))return {...schedule,source:"Special Leave"};
  if (schedule.override?.statusId === "vacation" && /^Vacation request\b/i.test(schedule.override.note || "")) {
    return { ...schedule, source: "Annual request" };
  }
  return schedule;
}

function isManualOverrideSchedule(schedule) {
  return schedule?.source === "Override";
}

function activeDrawerDepartmentId() {
  return ui.drawer?.departmentId || ui.selectedDepartmentId;
}

function workdayCount(profileId, startIso, endIso) {
  return workdayCountLogic(state, profileId, startIso, endIso);
}

function annualEligibleDates(profileId, startIso, endIso) {
  return annualEligibleDatesLogic(state, profileId, startIso, endIso);
}

function schedulerWeekGroups(dates) {
  return dates.reduce((groups, date) => {
    const info = isoWeekInfo(date);
    const last = groups.at(-1);
    if (last?.week === info.week && last?.year === info.year) {
      last.count += 1;
      last.endDate = date;
      return groups;
    }
    groups.push({ ...info, count: 1, startDate: date, endDate: date });
    return groups;
  }, []);
}

function renderSchedulerWeekBands(dates) {
  return `
    <div class="week-band-corner"><span>Weeks</span></div>
    ${schedulerWeekGroups(dates).map((group) => `
      <div class="week-band ${isWeekStart(group.startDate) ? "week-group-start" : ""}" style="grid-column: span ${group.count}" aria-label="Week ${group.week}, ${group.year}">
        <span>Week</span>
        <strong>${group.week}</strong>
      </div>
    `).join("")}
  `;
}

function coverageForDate(profiles, date) {
  return profiles.reduce((coverage, profile) => {
    const schedule = scheduleFor(profile.id, date);
    if (schedule.id === "ground") coverage.away += 1;
    else if (schedule.kind === "working") coverage.available += 1;
    else coverage.unavailable += 1;
    return coverage;
  }, { available: 0, unavailable: 0, away: 0 });
}

function coverageGroupsForDate(profiles, date) {
  return profiles.reduce((groups, profile) => {
    const schedule = scheduleFor(profile.id, date);
    const entry = { profile, schedule };
    if (schedule.id === "ground") groups.away.push(entry);
    else if (schedule.kind === "working") groups.available.push(entry);
    else groups.unavailable.push(entry);
    return groups;
  }, { available: [], unavailable: [], away: [] });
}

function coverageCountForStatusIds(statusIds) {
  return statusIds.reduce((coverage, statusId) => {
    const status = byId(state.statuses, statusId);
    if (status?.id === "ground") coverage.away += 1;
    else if (status?.kind === "working") coverage.available += 1;
    else coverage.unavailable += 1;
    return coverage;
  }, { available: 0, unavailable: 0, away: 0 });
}

function audit(action, entityType, entityId, detail) {
  const entry = {
    id: makeId("aud"),
    actorId: currentUser()?.id,
    action,
    entityType,
    entityId,
    detail,
    createdAt: new Date().toISOString()
  };
  state.auditLog.unshift(entry);
  if (dataStore?.mode === "supabase") void dataStore.insertAudit(entry);
}

function profileName(profile, fallback = "Employee") {
  const flag = countryFlag(profile?.basedIn);
  return `${escapeHtml(profile?.name || fallback)}${flag ? `<span class="profile-name-flag" aria-hidden="true" title="Based in ${countryLabel(profile.basedIn)}">${flag}</span>` : ""}`;
}

function avatar(profile) {
  if (!profile) return "<span>?</span>";
  if (profile.photo) return `<img src="${escapeHtml(profile.photo)}" alt="">`;
  const initials = String(profile.name || "?").split(" ").map((part) => part[0]).slice(0, 2).join("");
  return `<span>${escapeHtml(initials)}</span>`;
}

function escapeHtml(value = "") {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function rolePreviewTeamNames() {
  return visibleDepartments().map((department) => department.name).join(", ");
}

function rolePreviewLabel() {
  const role = effectiveRole();
  return role ? `${role.charAt(0).toUpperCase()}${role.slice(1)}` : "Role";
}

function renderRolePreviewBanner() {
  if (!isRolePreviewActive()) return "";
  return `
    <section class="role-preview-banner" aria-label="Role Preview is active">
      <div class="role-preview-banner-copy">
        <span class="role-preview-badge">Read only</span>
        <div>
          <strong>Previewing ${escapeHtml(rolePreviewLabel())} · ${escapeHtml(rolePreviewTeamNames())}</strong>
          <span>${escapeHtml(currentProfile()?.name || "")} · Your sign-in stays active.</span>
        </div>
      </div>
      <button type="button" class="ghost" data-exit-role-preview>Exit Preview</button>
    </section>
  `;
}

function renderRolePreviewSidebar() {
  if (!isRolePreviewActive()) return "";
  return `
    <section class="role-preview-sidebar" aria-label="Active role preview">
      <span class="eyebrow">Role Preview · Read only</span>
      <strong>${rolePreviewLabel()}</strong>
      <span>${escapeHtml(rolePreviewTeamNames())}</span>
      <button type="button" class="ghost wide" data-exit-role-preview>Exit Preview</button>
    </section>
  `;
}

function render() {
  const app = document.querySelector("#app");
  if (ui.loading) {
    app.innerHTML = `<main class="auth-shell"><div class="auth-card"><span class="eyebrow">Sport360 Scheduler</span><h1>Loading scheduler</h1><p>Preparing the workspace.</p></div></main>`;
    return;
  }

  const authVisible = dataStore?.mode === "supabase" && (
    ui.authMode !== "sign-in" ||
    !dataStore.session ||
    dataStore.session.recovery_pending
  );
  if (authVisible) {
    app.innerHTML = renderAuth();
    bindAuthEvents();
    applyMutationPendingUi();
    return;
  }

  if (appConfig.prelaunchMode && dataStore?.mode === "supabase" && dataStore.session && dataStore.prelaunchRestricted) {
    app.innerHTML = renderPrelaunchStatus();
    document.querySelector("#retry-profile-onboarding")?.addEventListener("click", reloadState);
    document.querySelector("#onboarding-form")?.addEventListener("submit", saveOnboardingProfile);
    document.querySelector("#edit-onboarding-profile")?.addEventListener("click", () => {
      ui.editingPendingOnboarding = true;
      render();
    });
    document.querySelector("#cancel-onboarding-edit")?.addEventListener("click", () => {
      ui.editingPendingOnboarding = false;
      ui.pendingOnboardingPhotoFile = null;
      ui.pendingOnboardingPhotoDataUrl = "";
      render();
    });
    bindOnboardingPhotoUploader();
    document.querySelector("#sign-out")?.addEventListener("click", signOut);
    applyMutationPendingUi();
    return;
  }

  if (ui.error && dataStore?.mode === "supabase" && dataStore.session) {
    app.innerHTML = `
      <main class="auth-shell">
        <div class="auth-card">
          <span class="eyebrow">Sport360 Scheduler</span>
          <h1>Live data could not load</h1>
          <p class="form-error">${ui.error}</p>
          <button class="primary wide" id="retry-live-load">Retry</button>
          <button class="ghost wide" id="sign-out">Sign out</button>
        </div>
      </main>
    `;
    document.querySelector("#retry-live-load")?.addEventListener("click", reloadState);
    document.querySelector("#sign-out")?.addEventListener("click", signOut);
    return;
  }

  try {
    if (ui.drawer?.type === "rotation-detail") {
      const rotationProfile = byId(state.profiles, ui.drawer.profileId || byId(state.rotationVersions, ui.drawer.rotationId)?.profileId);
      if (rotationProfile && canManageProfileDepartment(rotationProfile)) {
        ui.activeView = "rotations";
        if (!profileBelongsToDepartment(rotationProfile, ui.selectedDepartmentId) || !canManageDepartment(ui.selectedDepartmentId)) {
          ui.selectedDepartmentId = profileDepartmentIds(rotationProfile).find(canManageDepartment) || ui.selectedDepartmentId;
        }
      }
    }
    app.innerHTML = `
    <aside class="sidebar" ${ui.drawer?.type === "profile" ? 'inert aria-hidden="true"' : ""}>
      <div class="brand">
        <div class="brand-mark">S</div>
        <div>
          <strong>Sport360</strong>
          <span>Scheduler</span>
        </div>
      </div>
      <nav>
        ${navButton("me", "My Profile", icons.people)}
        ${navButton("scheduler", "Scheduler", icons.scheduler)}
        ${navButton("requests", "Requests", icons.requests)}
        ${navButton("team", "Team", icons.people)}
        ${navButton("rotations", "Rotations", icons.rotations)}
        ${canViewAnalytics() ? navButton("analytics", "Analytics", icons.activity) : ""}
        ${isAdmin() ? navButton("activity", "Activity", icons.activity) : ""}
        ${!isRolePreviewActive() && canStartRolePreview() ? navButton("settings", "Settings", icons.settings) : ""}
      </nav>
      ${dataStore.mode === "demo" ? isRolePreviewActive() ? `
        <div class="sidebar-card">
          <span class="eyebrow">Demo Access</span>
          <p class="hint">Role Preview session</p>
        </div>
      ` : `
        <div class="sidebar-card">
          <span class="eyebrow">Demo Access</span>
          <div class="demo-user-switcher">
            <div class="demo-user-display" aria-hidden="true"><strong>${escapeHtml(currentProfile()?.name || currentUser()?.email || "Choose person")}</strong><span>${escapeHtml([currentUser()?.role === "admin" ? "Admin" : currentUser()?.role === "lead" ? "Lead" : "Employee", currentProfile()?.title].filter(Boolean).join(" · "))}</span></div>
            <span class="demo-user-chevron" aria-hidden="true">${icons.chevron}</span>
            <select id="user-switcher" aria-label="Demo Access">
              ${state.users.map((user) => `<option value="${user.id}" ${state.currentUserId === user.id ? "selected" : ""}>${escapeHtml(byId(state.profiles,user.profileId)?.name || state.profiles.find(p=>p.userId===user.id)?.name || user.email)} · ${user.role === "admin" ? "Admin" : user.role === "lead" ? "Lead" : "Employee"}</option>`).join("")}
            </select>
          </div>
        </div>
        <button class="ghost wide" id="reset-demo">Reset demo data</button>
      ` : `
        <div class="sidebar-card">
          <span class="eyebrow">Live Supabase</span>
          <p class="hint">${escapeHtml(currentUser()?.email || "Signed in")}</p>
          ${isRolePreviewActive() ? "" : `<button class="ghost wide" id="sign-out">Sign out</button>`}
        </div>
      `}
      ${renderRolePreviewSidebar()}
      <div class="user-tile">
        <div class="avatar">${avatar(currentProfile())}</div>
        <div>
          <strong>${currentProfile()?.name || "Unclaimed user"}</strong>
          <span>${effectiveRole() || "guest"}${isRolePreviewActive() ? " preview" : ""}</span>
        </div>
      </div>
    </aside>
    <main class="workspace ${isRolePreviewActive() ? "role-preview-active" : ""}" ${ui.drawer?.type === "profile" ? 'inert aria-hidden="true"' : ""}>
      ${renderRolePreviewBanner()}
      ${timeOffUI?.enabled()?timeOffUI.pickerBar():""}
      ${renderActiveView()}
      ${ui.drawer?.type === "profile" ? "" : renderAppNotice()}
    </main>
    ${renderDrawer()}
  `;
    bindEvents();
    timeOffUI?.afterRender();
    focusAppShell();
  } catch (error) {
    showFatalError(error);
  }
}

function focusAppShell() {
  const app = document.querySelector("#app");
  const activeTag = document.activeElement?.tagName;
  if (!app || ["INPUT", "SELECT", "TEXTAREA", "BUTTON"].includes(activeTag)) return;
  requestAnimationFrame(() => {
    if (!["INPUT", "SELECT", "TEXTAREA", "BUTTON"].includes(document.activeElement?.tagName)) app.focus({ preventScroll: true });
  });
}

document.querySelector("#page-focus-sentinel")?.addEventListener("focus", () => {
  requestAnimationFrame(() => {
    document.querySelector("[data-view]")?.focus({ preventScroll: true });
  });
});

function showFatalError(error) {
  document.querySelector("#app").innerHTML = `
    <main class="auth-shell">
      <div class="auth-card">
        <span class="eyebrow">Sport360 Scheduler</span>
        <h1>Workspace needs a refresh</h1>
        <p class="form-error">${error.message || "The app could not finish loading this view."}</p>
        <button class="primary wide" id="retry-live-load">Reload Data</button>
        <button class="ghost wide" id="sign-out">Sign out</button>
      </div>
    </main>
  `;
  document.querySelector("#retry-live-load")?.addEventListener("click", reloadState);
  document.querySelector("#sign-out")?.addEventListener("click", signOut);
}

function renderAppNotice() {
  if (dataStore?.mode === "supabase" && !dataStore.session) return "";
  if (!ui.notice && !noticeQueue.length) return "";
  return `<div class="app-notice-stack">
    ${ui.notice ? `<div class="app-notice ${ui.noticeKind || "info"}" role="status">
      <span>${escapeHtml(ui.notice)}</span>
      <button type="button" class="icon-button" id="dismiss-notice" aria-label="Dismiss notice" title="Dismiss notice">${icons.close}</button>
    </div>` : ""}
    ${noticeQueue.map((notice, index) => {
      const entering = !notice.entered;
      notice.entered = true;
      return `<div class="notice-toast ${notice.kind} ${entering ? "is-entering" : ""} ${!ui.notice && index === 0 ? "app-notice" : ""}" data-success-notice="${notice.id}" role="${notice.kind === "error" ? "alert" : "status"}">
        <span>${escapeHtml(notice.message)}</span>
        <button type="button" class="icon-button" ${!ui.notice && index === 0 ? 'id="dismiss-notice"' : ""} data-dismiss-success="${notice.id}" aria-label="Dismiss notice">${icons.close}</button>
      </div>`;
    }).join("")}

  </div>`;
}

function renderAuth() {
  const feedback = `
    ${ui.error ? `<p class="form-error" role="alert">${ui.error}</p>` : ""}
    ${ui.notice ? `<p class="${ui.noticeKind === "error" ? "form-error" : "form-notice"}" role="status" aria-live="polite">${ui.notice}</p>` : ""}
  `;
  const brand = `
    <div class="brand auth-brand">
      <div class="brand-mark">S</div>
      <div><strong>Sport360</strong><span>Scheduler</span></div>
    </div>
  `;

  if (ui.authMode === "signup-confirmation") {
    return `
      <main class="auth-shell">
        <section class="auth-card auth-confirmation-card" aria-labelledby="signup-confirmation-title">
          ${brand}
          <div>
            <span class="eyebrow">Confirm Your Email</span>
            <h1 id="signup-confirmation-title">Check your inbox</h1>
            <p>Open the confirmation link sent to your email, then return here to sign in.</p>
          </div>
          <p class="form-notice auth-confirmation-message" role="status">
            Account created. Check your email if confirmation is enabled, then sign in here.
          </p>
          <button class="primary wide" type="button" id="continue-to-sign-in">Sign In to Continue</button>
        </section>
      </main>
    `;
  }

  if (ui.authMode === "reset-password") {
    return `
      <main class="auth-shell">
        <form class="auth-card" id="password-reset-form">
          ${brand}
          <div>
            <span class="eyebrow">Account Recovery</span>
            <h1>Choose a new password</h1>
            <p>Use a strong password you do not use for another account.</p>
          </div>
          ${feedback}
          <label>New password<input name="password" type="password" autocomplete="new-password" minlength="8" data-password-field required></label>
          <label>Confirm new password<input name="confirmPassword" type="password" autocomplete="new-password" minlength="8" data-password-field required></label>
          <label class="password-visibility"><input type="checkbox" data-password-visibility><span>Show passwords</span></label>
          <button class="primary wide" name="intent" value="update-password">Update Password</button>
          <button class="ghost wide" type="button" id="cancel-password-recovery">Cancel and return to sign in</button>
          <p class="hint">Use at least 8 characters. You will sign in again after the password is updated.</p>
        </form>
      </main>
    `;
  }

  if (ui.authMode === "forgot-password") {
    return `
      <main class="auth-shell">
        <form class="auth-card" id="password-recovery-form">
          ${brand}
          <div>
            <span class="eyebrow">Account Recovery</span>
            <h1>Reset your password</h1>
            <p>Enter the work email assigned to your Sport360 account.</p>
          </div>
          ${feedback}
          <label>Email<input name="email" type="email" autocomplete="email" required autofocus></label>
          <button class="primary wide" name="intent" value="send-recovery">Send Recovery Link</button>
          <button class="ghost wide" type="button" id="back-to-sign-in">Back to sign in</button>
          <p class="hint">For security, the confirmation is the same whether or not an account exists.</p>
        </form>
      </main>
    `;
  }

  return `
    <main class="auth-shell">
      <form class="auth-card" id="auth-form">
        ${brand}
        <div>
          <span class="eyebrow">${appConfig.prelaunchMode ? "Team Profile Setup" : "Supabase Sign In"}</span>
          <h1>${appConfig.prelaunchMode ? "Create your Sport360 account" : appConfig.allowSignup ? "Claim your schedule profile" : "Sign in to your schedule"}</h1>
          <p>${appConfig.prelaunchMode ? "Register with your email, then add your name and optional profile photo." : appConfig.allowSignup ? "Use the same email that was created on your employee profile." : "Access is created by your Sport360 administrator. Use your assigned work email."}</p>
        </div>
        ${feedback}
        ${appConfig.googleAuthEnabled ? `
          <button class="ghost wide google-auth-button" type="button" id="google-sign-in">
            <span class="google-auth-mark">${icons.google}</span>
            <span>Continue with Google</span>
          </button>
          <div class="auth-divider" aria-hidden="true"><span>or use email</span></div>
        ` : ""}
        <label>Email<input name="email" type="email" autocomplete="email" required value="${escapeHtml(ui.pendingSignupEmail)}"></label>
        <label>Password<input name="password" type="password" autocomplete="current-password" data-password-field required></label>
        <div class="auth-password-actions">
          <label class="password-visibility"><input type="checkbox" data-password-visibility><span>Show password</span></label>
          <button class="auth-link" type="button" id="forgot-password">Forgot password?</button>
        </div>
        ${appConfig.prelaunchMode && appConfig.allowSignup
          ? `<button class="primary wide" name="intent" value="sign-up">Create Account</button>
             <button class="ghost wide" name="intent" value="sign-in">Sign In</button>`
          : `<button class="primary wide" name="intent" value="sign-in">Sign In</button>
             ${appConfig.allowSignup ? `<button class="ghost wide" name="intent" value="sign-up">Create Account</button>` : ""}`}
        <p class="hint">${appConfig.prelaunchMode ? "Submitting your basic profile does not open the scheduler. An administrator will review and link your account later." : appConfig.allowSignup ? "After sign-in, the app links your account to the unclaimed profile with the same email." : "If your access is not ready, contact your administrator instead of creating another account."}</p>
      </form>
    </main>
  `;
}

function renderPrelaunchStatus() {
  const submission = dataStore.onboardingSubmission;
  const accountEmail = submission?.email || dataStore.session?.user?.email || "";

  if (ui.error && !submission) {
    return `
      <main class="auth-shell prelaunch-shell">
        <section class="auth-card prelaunch-card" aria-labelledby="prelaunch-error-title">
          <div class="brand auth-brand">
            <div class="brand-mark">S</div>
            <div><strong>Sport360</strong><span>Scheduler</span></div>
          </div>
          <div>
            <span class="eyebrow">Profile Setup</span>
            <h1 id="prelaunch-error-title">Profile setup could not load</h1>
            <p>Your scheduler access remains closed. Retry the secure profile setup request.</p>
          </div>
          <p class="form-error" role="alert">${escapeHtml(ui.error)}</p>
          <button class="primary wide" id="retry-profile-onboarding">Try Again</button>
          <button class="ghost wide" id="sign-out">Use Another Account</button>
        </section>
      </main>
    `;
  }

  if (submission?.status === "pending" && !ui.editingPendingOnboarding) {
    return `
      <main class="auth-shell prelaunch-shell">
        <section class="auth-card prelaunch-card prelaunch-waiting-card" aria-labelledby="prelaunch-title">
          <div class="brand auth-brand">
            <div class="brand-mark">S</div>
            <div><strong>Sport360</strong><span>Scheduler</span></div>
          </div>
          <div class="prelaunch-waiting-message" role="status" aria-live="polite">
            <span class="prelaunch-status-mark" aria-hidden="true"></span>
            <div>
              <span class="eyebrow">Profile Submitted</span>
              <h1 id="prelaunch-title">Waiting for Admin setup</h1>
              <p>Your details are saved. An administrator will review and connect your account before scheduler access opens.</p>
            </div>
          </div>
          <dl class="prelaunch-profile">
            <div><dt>Name</dt><dd>${escapeHtml(submission.name)}</dd></div>
            <div><dt>Email</dt><dd>${escapeHtml(accountEmail)}</dd></div>
          </dl>
          <div class="prelaunch-note">
            <strong>No scheduler access yet</strong>
            <span>You can safely close this page and return later. Your submitted profile will remain saved.</span>
          </div>
          <button class="ghost wide" type="button" id="edit-onboarding-profile">Edit Name or Photo</button>
          <button class="ghost wide" type="button" id="sign-out">Sign Out</button>
        </section>
      </main>
    `;
  }

  if (!submission || submission.status === "pending") {
    const photo = ui.pendingOnboardingPhotoDataUrl || submission?.photo || "";
    const profile = { name: submission?.name || "?", photo };
    return `
      <main class="auth-shell prelaunch-shell">
        <form class="auth-card prelaunch-card" id="onboarding-form" aria-labelledby="prelaunch-title">
          <div class="brand auth-brand">
            <div class="brand-mark">S</div>
            <div><strong>Sport360</strong><span>Scheduler</span></div>
          </div>
          <div>
            <span class="eyebrow">${submission ? "Edit Submitted Profile" : "Basic Profile"}</span>
            <h1 id="prelaunch-title">${submission ? "Update your details" : "Tell us who you are"}</h1>
            <p>${submission ? "Correct your name or photo, then return to the Admin setup status." : "Add your name and an optional photo. Your administrator will handle departments, roles, and scheduler access."}</p>
          </div>
          <label>Email<input type="email" value="${escapeHtml(accountEmail)}" readonly aria-readonly="true"></label>
          <label>Name<input name="name" type="text" autocomplete="name" minlength="2" maxlength="120" required value="${escapeHtml(submission?.name || "")}" placeholder="Your full name"></label>
          <div class="photo-uploader" id="onboarding-photo-dropzone">
            <div class="avatar large" id="onboarding-photo-preview">${avatar(profile)}</div>
            <div>
              <strong>${photo ? "Change photo" : "Add a photo (optional)"}</strong>
              <span>JPG, PNG, WebP, or GIF under 750 KB.</span>
            </div>
            <input id="onboarding-photo-input" type="file" accept="image/jpeg,image/png,image/webp,image/gif" aria-label="Choose profile photo">
          </div>
          <div class="prelaunch-note">
            <strong>No scheduler access yet</strong>
            <span>Your submission contains only your account email, name, and optional photo.</span>
          </div>
          <button class="primary wide">${submission ? "Save Changes" : "Submit Profile"}</button>
          ${submission ? `<button class="ghost wide" type="button" id="cancel-onboarding-edit">Cancel</button>` : ""}
          <button class="ghost wide" type="button" id="sign-out">Sign Out</button>
        </form>
      </main>
    `;
  }

  return `
    <main class="auth-shell prelaunch-shell">
      <section class="auth-card prelaunch-card" aria-labelledby="prelaunch-title">
        <div class="brand auth-brand">
          <div class="brand-mark">S</div>
          <div><strong>Sport360</strong><span>Scheduler</span></div>
        </div>
        <div class="prelaunch-status" role="status">
          <span class="prelaunch-status-mark" aria-hidden="true"></span>
          <span>Profile linked</span>
        </div>
        <div>
          <span class="eyebrow">Welcome to Sport360</span>
          <h1 id="prelaunch-title">Your account is ready</h1>
          <p>An administrator linked your profile. The scheduler is still being prepared, so access will open later.</p>
        </div>
        <dl class="prelaunch-profile">
          <div><dt>Name</dt><dd>${escapeHtml(submission.name)}</dd></div>
          <div><dt>Email</dt><dd>${escapeHtml(accountEmail)}</dd></div>
        </dl>
        <div class="prelaunch-note">
          <strong>No action needed</strong>
          <span>Return here when Sport360 announces that scheduler access is open.</span>
        </div>
        <button class="ghost wide" id="sign-out">Sign Out</button>
      </section>
    </main>
  `;
}

function navButton(id, label, icon) {
  const active = ui.activeView === id || (ui.activeView === "profile-page" && id === "team");
  return `<button class="nav-item ${active ? "active" : ""}" data-view="${id}" ${active ? 'aria-current="page"' : ""}>${icon}<span>${label}</span></button>`;
}

function renderActiveView() {
  const previousView = document.querySelector(".view-stage")?.dataset.activeView;
  const enteringClass = previousView !== ui.activeView ? " is-entering" : "";
  let content;
  if (ui.activeView === "me") content = renderMyProfile();
  else if (ui.activeView === "profile-page") content = renderProfilePage();
  else if (ui.activeView === "requests") content = renderRequests();
  else if (["team", "people", "hierarchy", "departments"].includes(ui.activeView)) content = renderTeam();
  else if (ui.activeView === "rotations") content = renderRotations();
  else if (ui.activeView === "analytics") content = renderAnalytics();
  else if (ui.activeView === "activity") content = renderActivity();
  else if (ui.activeView === "settings") content = renderSettings();
  else content = renderScheduler();
  return `<div class="view-stage${enteringClass}" data-active-view="${ui.activeView}">${content}</div>`;
}

function canViewAnalytics() { return isAdmin() || isLead(); }

function invalidateAnalytics() {
  const a=ui.analytics;
  a.token++;a.key="";a.status="idle";a.snapshot=null;a.days=null;a.model=null;a.error="";
}

function analyticsContext() {
  const a=ui.analytics;
  const departments=visibleDepartments();
  if(a.departmentId!=="all"&&!departments.some(d=>d.id===a.departmentId))a.departmentId="all";
  const preview=isRolePreviewActive();
  const departmentId=preview?ui.rolePreview.departmentId:a.departmentId==="all"?null:a.departmentId;
  if(!a.includeEarlier) {
    if(a.month<analyticsTrackingStart.slice(0,7)) a.month=analyticsTrackingStart.slice(0,7);
    if(a.customMonths) {
      a.customMonths.start=a.customMonths.start<"2026-11"?"2026-11":a.customMonths.start;
      a.customMonths.end=a.customMonths.end<a.customMonths.start?a.customMonths.start:a.customMonths.end;
    }
  }
  const range=analyticsRange(a.month,a.period,a.customMonths,{includeEarlier:a.includeEarlier});
  const lastYear=Number(range.end.slice(0,4));
  const years=Array.from({length:lastYear-range.year+1},(_,index)=>range.year+index);
  const params={departmentId,directOnly:preview};
  const key=JSON.stringify([state.currentUserId,effectiveRole(),preview?ui.rolePreview:null,params,years]);
  return {params,years,range,key,departments};
}

async function loadAnalytics(context) {
  const a=ui.analytics,token=++a.token;
  a.key=context.key;a.status="loading";a.snapshot=null;a.days=null;a.model=null;a.error="";
  const isCurrent=()=>a.token===token&&canViewAnalytics()&&analyticsContext().key===context.key;
  try {
    const snapshots=[];
    for(let index=0;index<context.years.length;index+=6) {
      const chunk=await Promise.all(context.years.slice(index,index+6)
        .map(year=>dataStore.getAnalytics({...context.params,year})));
      if(!isCurrent())return;
      snapshots.push(...chunk);
    }
    const uniqueRows=(key)=>[...new Map(snapshots.flatMap(snapshot=>snapshot[key].map(row=>[row.id,row]))).values()];
    a.snapshot={profiles:uniqueRows("profiles"),departments:uniqueRows("departments"),statuses:uniqueRows("statuses"),vacationRequests:uniqueRows("vacationRequests")};
    a.days=snapshots.flatMap(resolveAnalyticsDays);a.status="ready";a.justLoaded=true;
    if(ui.activeView==="analytics")render();
  } catch(error) {
    if(!isCurrent())return;
    a.status="error";a.error=error.message||"Analytics could not load.";
    if(ui.activeView==="analytics")render();
  }
}

function renderAnalytics() {
  if(!canViewAnalytics()){invalidateAnalytics();return `${renderTopbar("Analytics","Admin and Lead access only.","")}<section class="empty-state">You do not have access to Analytics.</section>`;}
  const a=ui.analytics,context=analyticsContext();
  if(a.key!==context.key)void loadAnalytics(context);
  const {range}=context;
  a.model=a.status==="ready"?aggregateAnalytics(a.snapshot,a.days,a.month,a.period,a.customMonths,{includeEarlier:a.includeEarlier}):null;
  if(a.model) {
    const levels=new Map(state.profiles.map(profile=>[profile.id,profile.seniorityLevel]));
    for(const person of a.model.people) person.seniorityLevel=normalizeHierarchyLevel(levels.get(person.id));
  }
  const entering=a.justLoaded;a.justLoaded=false;
  const months=(selected,year)=>Array.from({length:12},(_,index)=>{const id=String(index+1).padStart(2,"0");return `<option value="${id}" ${selected===id?"selected":""} ${!a.includeEarlier&&year==="2026"&&id<"11"?"disabled":""}>${new Date(2026,index,1).toLocaleDateString("en-GB",{month:"long"})}</option>`;}).join("");
  const years=(selected)=>Array.from({length:101},(_,index)=>2000+index).map(year=>`<option value="${year}" ${selected===String(year)?"selected":""} ${!a.includeEarlier&&year<2026?"disabled":""}>${year}</option>`).join("");
  const monthFields=(label,name,month)=>`<fieldset class="analytics-range-endpoint"><legend>${label}</legend>
    <select name="${name}Month" aria-label="${label} month">${months(month.slice(5),month.slice(0,4))}</select>
    <select name="${name}Year" aria-label="${label} year">${years(month.slice(0,4))}</select>
  </fieldset>`;
  const custom=a.period==="custom";
  const rangeControls=custom?`<form id="analytics-custom-range" class="analytics-custom-range">
    ${monthFields("From","start",a.customMonths.start)}
    ${monthFields("Through","end",a.customMonths.end)}
    <button class="ghost" type="submit">Apply range</button>
  </form>`:"";
  const controls=`<div class="analytics-controls"><label>Team<select id="analytics-department">${isRolePreviewActive()?"":'<option value="all">All teams</option>'}${context.departments.map(d=>`<option value="${d.id}" ${a.departmentId===d.id||isRolePreviewActive()?"selected":""}>${escapeHtml(d.name)}</option>`).join("")}</select></label>
    ${custom?"":`<label>Month<select id="analytics-month">${months(a.month.slice(5),a.month.slice(0,4))}</select></label><label>Year<select id="analytics-year">${years(a.month.slice(0,4))}</select></label>`}
    <label>Period<select id="analytics-period">${[["month","Month"],["quarter","Quarter"],["year","Year"],["custom","Custom"]].map(([id,label])=>`<option value="${id}" ${a.period===id?"selected":""}>${label}</option>`).join("")}</select></label>
    ${rangeControls}
    <div class="analytics-utility">
      <button class="ghost" id="analytics-earlier-history" aria-pressed="${a.includeEarlier}" title="Explicitly include dates before this app began tracking">${icons.scheduler} Earlier history</button>
      <button class="ghost" id="analytics-refresh" title="Reload saved Analytics data">${icons.rotations} Refresh</button>
      <button class="ghost" id="analytics-export" ${a.model?"":"disabled"}>${icons.upload} CSV</button>
    </div></div>`;
  const scope=context.params.departmentId?context.departments.find(d=>d.id===context.params.departmentId)?.name:"All teams";
  return `${renderTopbar("Analytics",`${escapeHtml(scope)} · ${range.label} · Planned from saved schedules`,controls)}
    <p class="analytics-tracking-note">${a.includeEarlier ? "Earlier history included by request." : "Tracking begins 1 November 2026. Earlier dates are excluded from totals, charts and recorded-schedule coverage."}</p>
    ${a.status==="error"?`<section class="empty-state analytics-error" role="alert"><strong>Analytics could not load</strong><span>${escapeHtml(a.error)}</span><span>For a new deployment, apply migration 034 and audit 022 first.</span><button class="primary" id="analytics-retry">Retry</button></section>`:a.model?renderAnalyticsDashboard(a.model,{sort:a.sort,hierarchy:a.hierarchy,levels:seniorityLevels,entering,personLabel:p=>profileName(byId(state.profiles,p.id)||p)}):'<section class="analytics-loading" role="status" aria-live="polite"><span>Loading schedule analytics…</span><div></div><div></div><div></div></section>'}`;
}

function bindAnalyticsEvents() {
  if(ui.activeView!=="analytics"||!canViewAnalytics())return;
  const a=ui.analytics;
  const updateAndFocus=selector=>{render();document.querySelector(selector)?.focus({preventScroll:true});};
  for(const [selector,field] of [["#analytics-month","monthPart"],["#analytics-year","year"],["#analytics-period","period"],["#analytics-department","departmentId"]]) {
    document.querySelector(selector)?.addEventListener("change",event=>{
      if(!event.target.value||!event.target.checkValidity())return;
      if(field==="period"&&event.target.value==="custom"&&!a.customMonths) {
        const {start,end}=analyticsRange(a.month,a.period,undefined,{includeEarlier:a.includeEarlier});
        a.customMonths={start:start.slice(0,7),end:end.slice(0,7)};
      }
      if(field==="monthPart") a.month=`${a.month.slice(0,4)}-${event.target.value}`;
      else if(field==="year") a.month=`${event.target.value}-${a.month.slice(5)}`;
      else a[field]=event.target.value;
      updateAndFocus(selector);
    });
  }
  document.querySelector("#analytics-earlier-history")?.addEventListener("click",()=>{a.includeEarlier=!a.includeEarlier;updateAndFocus("#analytics-earlier-history");});
  const rangeForm=document.querySelector("#analytics-custom-range");
  if(rangeForm) {
    const {startMonth,startYear,endMonth,endYear}=rangeForm.elements;
    const updateRangeLimits=()=>{
      const minimumMonth=!a.includeEarlier&&startYear.value==="2026"?"11":"01";
      for(const option of startMonth.options) option.disabled=option.value<minimumMonth;
      if(startMonth.value<minimumMonth)startMonth.value=minimumMonth;
      for(const option of endYear.options) option.disabled=option.value<startYear.value || (!a.includeEarlier && option.value<"2026");
      if(endYear.value<startYear.value) endYear.value=startYear.value;
      const earliestMonth=endYear.value===startYear.value?startMonth.value:"01";
      for(const option of endMonth.options) option.disabled=option.value<earliestMonth;
      if(endMonth.value<earliestMonth) endMonth.value=earliestMonth;
    };
    updateRangeLimits();
    rangeForm.addEventListener("change",updateRangeLimits);
    rangeForm.addEventListener("submit",(event)=>{
      event.preventDefault();
      a.customMonths={start:`${startYear.value}-${startMonth.value}`,end:`${endYear.value}-${endMonth.value}`};
      updateAndFocus("#analytics-custom-range button");
    });
  }
  document.querySelector("#analytics-hierarchy")?.addEventListener("change",(event)=>{
    a.hierarchy=event.target.value;
    updateAndFocus("#analytics-hierarchy");
  });
  for(const id of ["#analytics-retry","#analytics-refresh"])document.querySelector(id)?.addEventListener("click",()=>{invalidateAnalytics();render();});
  document.querySelectorAll("[data-analytics-month]").forEach(button=>button.addEventListener("click",()=>{a.month=button.dataset.analyticsMonth;a.period="month";updateAndFocus(`[data-analytics-month="${a.month}"]`);}));
  document.querySelectorAll("[data-analytics-sort]").forEach(button=>button.addEventListener("click",()=>{
    const key=button.dataset.analyticsSort;
    a.sort={key,direction:a.sort.key===key&&a.sort.direction==="asc"?"desc":"asc"};updateAndFocus(`[data-analytics-sort="${key}"]`);
  }));
  document.querySelector("#analytics-export")?.addEventListener("click",()=>{
    if(!canViewAnalytics()||a.status!=="ready"||a.key!==analyticsContext().key||!a.model)return;
    const people=analyticsPeople(a.model.people,a.hierarchy,a.sort,seniorityLevels);
    const url=URL.createObjectURL(new Blob([analyticsCsv({...a.model,people})],{type:"text/csv;charset=utf-8"}));
    const link=document.createElement("a");link.href=url;link.download=`sport360-analytics-${a.model.range.start}-${a.model.range.end}.csv`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
  });
  if(a.model)bindAnalyticsProbe(a.model);
}

function renderMyProfile() {
  const profile = currentProfile();
  if (!profile) {
    return `
      ${renderTopbar("My Profile", "This account has not claimed a profile yet.", "")}
      <section class="empty-state">
        <strong>No linked profile</strong>
        <span>Ask an admin to create a profile using your sign-in email, then sign in again to claim it.</span>
      </section>
    `;
  }
  const upcoming = datesBetween(todayIso, addDays(todayIso, 6));
  const leave = ui.myProfileTab === "leave";
  return `
    ${renderTopbar("My Profile", "Your personal schedule and leave.", `<button class="primary" data-open-drawer="profile" data-profile-id="${profile.id}">Edit My Profile</button>`)}
    ${renderProfileHero(profile, true)}
    <div class="my-profile-tabs" role="tablist" aria-label="My Profile sections">
      ${[["schedule", "Schedule", icons.scheduler], ["leave", "Leave & balances", icons.vacation]].map(([key,title,icon])=>`<button type="button" role="tab" id="my-profile-${key}-tab" data-my-profile-tab="${key}" aria-controls="my-profile-${key}-panel" aria-selected="${(key==='leave')===leave}" tabindex="${(key==='leave')===leave?0:-1}">${icon||icons.scheduler}<span>${title}</span></button>`).join("")}
    </div>
    <section id="my-profile-${leave?'leave':'schedule'}-panel" role="tabpanel" aria-labelledby="my-profile-${leave?'leave':'schedule'}-tab" tabindex="0">
      ${leave ? renderMyProfileLeave(profile) : `<div class="my-profile-layout my-profile-schedule">
        <div class="my-profile-side"><section class="list-panel my-shifts"><span class="eyebrow">Upcoming</span>${upcoming.map(date=>renderUpcomingShiftRow(profile,date)).join("")}</section></div>
        ${renderPersonMonthCalendar(profile,"page")}
      </div>`}
    </section>
  `;
}

function renderMyProfileLeave(profile) {
  const workflow = timeOffUI?.enabled();
  return `<div class="profile-leave-dashboard">
    <div class="profile-leave-credits">${workflow ? timeOffUI.renderProfile(profile,{part:'credits',layout:'page'}) : state.lowDaysEnabled ? renderMyLowDays(profile) : '<section class="list-panel"><h2>Days owed</h2><p class="hint">No replacement days recorded.</p></section>'}</div>
    <div class="profile-leave-summary">${renderAnnualHistory(profile,true)}${renderProfileQuickStats(profile,'month')}</div>
    ${renderProfileSpecialLeave(profile)}
    ${workflow ? timeOffUI.renderProfile(profile,{part:'requests'}) : `<section class="list-panel profile-time-off-requests"><h2>Annual requests</h2>${vacationRequestsForProfile(profile.id).slice(0,6).map(r=>`<button class="vacation-mini ${r.status}" data-open-drawer="request-detail" data-request-id="${r.id}"><strong>${r.status}</strong><span>${r.startDate} to ${r.endDate}</span></button>`).join("")||'<p class="hint">No annual requests recorded.</p>'}</section>`}
  </div>`;
}

function renderProfilePage() {
  const profile = byId(state.profiles, ui.profileViewId) || currentProfile();
  if (!profile) return renderMyProfile();
  const department = byId(state.departments, profile.departmentId);
  const departmentSummary = profileDepartmentNames(profile).join(", ") || "No department";
  const vacationRequests = vacationRequestsForProfile(profile.id).slice(0, 6);
  const upcoming = datesInRange().slice(0, 7);
  const actions = `
    <div class="top-actions">
      <button class="ghost" data-view="scheduler">Back to Scheduler</button>
      ${canEditProfile(profile) ? `<button class="primary" data-open-drawer="profile" data-profile-id="${profile.id}">Edit Profile</button>` : ""}
    </div>
  `;
  return `
    ${renderTopbar(profile.name, `${profile.title} · ${departmentSummary}`, actions)}
    <section class="profile-page-layout">
      <aside class="profile-page-side">
        ${renderProfileHero(profile)}
        ${renderProfileQuickStats(profile)}
        <template>
        <article class="my-profile-hero">
          <div class="avatar xlarge">${avatar(profile)}</div>
          <div>
            <span class="eyebrow">${profile.userId ? roleForProfile(profile) : "Unclaimed"}</span>
            <h2>${profileName(profile)}</h2>
            <p>${escapeHtml(profile.email)}</p>
          </div>
        </article>
        <div class="detail-line"><span>Department</span><strong>${department?.name || "No department"}</strong></div>
        <div class="detail-line"><span>Based in</span><strong class="profile-country">${countryFlag(profile.basedIn)}${countryLabel(profile.basedIn)}</strong></div>
      <div class="detail-line"><span>Annual</span><strong class="${profile.remainingVacationDays < 0 ? "annual-negative" : ""}">${profile.remainingVacationDays} / ${profile.yearlyVacationDays+(profile.annualCarriedDays || 0)}${profile.remainingVacationDays < 0 ? " · Negative balance" : ""}</strong></div>
        <div class="detail-line"><span>Claiming</span><strong>${profile.userId ? "Account linked" : "Waiting"}</strong></div>
        </template>
        <section class="list-panel my-shifts">
          <span class="eyebrow">Upcoming</span>
          ${upcoming.map((date) => renderUpcomingShiftRow(profile, date)).join("")}
        </section>
      </aside>
      <div class="profile-page-main">
        ${renderPersonMonthCalendar(profile, "page")}
        ${renderProfileInfoCards(profile)}
        <section class="list-panel">
          <span class="eyebrow">Annual Requests</span>
          ${vacationRequests.length ? vacationRequests.map((request) => `
            <button class="vacation-mini ${request.status}" data-open-drawer="request-detail" data-request-id="${request.id}">
              <strong>${request.status}</strong>
              <span>${request.startDate} to ${request.endDate}</span>
            </button>
          `).join("") : `<p class="hint">No annual requests for this employee yet.</p>`}
        </section>
      </div>
    </section>
  `;
}

function renderUpcomingShiftRow(profile, date) {
  const presentation = shiftPresentation(profile, date);
  return `
    <button class="request-row ${presentation.visualId}" data-open-drawer="calendar-day" data-profile-id="${profile.id}" data-date="${date}">
      <span class="shift-icon">${presentation.icon}</span>
      <div>
        <strong>${formatDay(date)} ${formatDate(date)}</strong>
        <span>${escapeHtml(presentation.label)} - ${presentation.source}</span>
      </div>
    </button>
  `;
}

function renderProfileHero(profile, personal = false) {
  if (personal) return `<article class="profile-hero-card personal-profile-hero">
    <div class="avatar xlarge">${avatar(profile)}</div><div class="personal-profile-identity"><h2>${profileName(profile)}</h2><p>${escapeHtml(profile.title)}</p><span class="profile-contact">${escapeHtml(profile.email)}</span></div>
    <dl class="profile-identity-facts"><div><dt>Department</dt><dd>${escapeHtml(profileDepartmentNames(profile).join(", ")||"No department")}</dd></div><div><dt>Position</dt><dd>${escapeHtml(hierarchyLevelLabel(profile.seniorityLevel))}</dd></div><div><dt>Based in</dt><dd class="profile-country">${countryFlag(profile.basedIn)}${countryLabel(profile.basedIn)}</dd></div></dl>
  </article>`;
  const departments = profileDepartmentNames(profile);
  const departmentSummary = departments.join(", ") || "No department";
  const role = profile.userId ? roleForProfile(profile) : "unclaimed";
  return `
    <article class="profile-hero-card">
      <div class="avatar xlarge">${avatar(profile)}</div>
      <div>
        <span class="eyebrow">${role}</span>
        <h2>${profileName(profile)}</h2>
        <p>${escapeHtml(profile.title)} · ${escapeHtml(departmentSummary)}</p>
        <div class="profile-tags">
          <span>${role}</span>
          <span>${profile.userId ? "claimed" : "unclaimed"}</span>
          ${departments.length ? departments.map((department) => `<span>${department}</span>`).join("") : `<span>no department</span>`}
        </div>
      </div>
    </article>
  `;
}

function renderProfileQuickStats(profile, mode = "summary") {
  const monthStart = `${ui.calendarMonth}-01`;
  const monthEnd = `${addMonths(ui.calendarMonth, 1)}-01`;
  const monthDates = datesBetween(monthStart, addDays(monthEnd, -1));
  const monthSchedules = monthDates.map((date) => scheduleFor(profile.id, date));
  const workDays = monthSchedules.filter((schedule) => schedule.kind === "working" && schedule.id !== "ground").length;
  const leaveDays = monthSchedules.filter((schedule) => schedule.kind === "leave").length;
  const manualDays = monthDates.filter((date) => isManualOverrideSchedule(scheduleFor(profile.id, date))).length;
  if (mode === "month") return `<section class="list-panel profile-month-stats"><h3>${parseDate(monthStart).toLocaleDateString("en-GB",{month:"long",year:"numeric"})}</h3><div class="profile-stat-grid">${[["Work days",workDays],["Leave days",leaveDays],["Manual changes",manualDays]].map(([title,count])=>`<article><span>${title}</span><strong>${count}</strong></article>`).join("")}</div></section>`;
  return `
    <div class="profile-stat-grid">
      <article><span>Annual</span><strong class="${profile.remainingVacationDays < 0 ? "annual-negative" : ""}">${profile.remainingVacationDays}</strong><em>${profile.yearlyVacationDays} allowance + ${profile.annualCarriedDays || 0} carried</em></article>
      <article><span>Work days</span><strong>${workDays}</strong><em>${parseDate(monthStart).toLocaleDateString("en-US", { month: "short" })}</em></article>
      <article><span>Leave</span><strong>${leaveDays}</strong><em>${manualDays} manual</em></article>
    </div>
  `;
}

function countryChoices(name, selected, disabled = false, multiple = false) {
  return `<fieldset class="country-choices" ${disabled ? "disabled" : ""}><legend>${multiple ? "Eligible countries" : "Based in"}</legend>
    ${countries.map(([id,label]) => `<label><input type="${multiple ? "checkbox" : "radio"}" name="${name}" value="${id}" ${selected.includes(id) ? "checked" : ""} ${multiple ? "" : "required"}>${countryFlag(id)}<span>${label}</span></label>`).join("")}</fieldset>`;
}

function renderAnnualHistory(profile, cards = false) {
  const balances = (state.annualBalances || []).filter(b => b.profileId === profile.id).sort((a,b) => b.year-a.year);
  if (cards) {
    const years = balances.length ? balances : [{year:profile.annualBalanceYear||Number(todayIso.slice(0,4)),allowance:profile.yearlyVacationDays,carried:profile.annualCarriedDays||0,remaining:profile.remainingVacationDays}];
    return `<section class="annual-history list-panel annual-balance-cards"><h3>Annual balances</h3>${years.map(b=>`<article class="annual-year-card"><h4>${b.year}</h4><dl>${[["Allowance",b.allowance],["Carried in",b.carried||0],["Total entitlement",b.allowance+(b.carried||0)],["Days left",b.remaining]].map(([title,value])=>`<div><dt>${title}</dt><dd class="${title==='Days left'&&value<0?'annual-negative':''}">${value}${title==='Days left'&&value<0?'<small>Negative balance</small>':''}</dd></div>`).join("")}</dl></article>`).join("")}</section>`;
  }
  if (!balances.length) return "";
  return `<section class="annual-history list-panel"><h3>Annual balances</h3>
    <table aria-label="Annual balances by year"><thead><tr><th>Year</th><th>Allowance</th><th>Carried in</th><th>Total entitlement</th><th>Days left</th></tr></thead>
    <tbody>${balances.map(b => `<tr><th>${b.year}</th><td>${b.allowance}</td><td>${b.carried || 0}</td><td>${b.allowance+(b.carried || 0)}</td><td class="${b.remaining < 0 ? "annual-negative" : ""}">${b.remaining}${b.remaining < 0 ? " · Negative balance" : ""}</td></tr>`).join("")}</tbody></table></section>`;
}

function requestsForSummary(){
  if(!timeOffUI?.enabled())return state.vacationRequests;
  return [...state.timeOff.requests,...state.vacationRequests.filter(r=>!r.timeOffRequestId),...state.specialLeave.requests.filter(r=>!r.timeOffRequestId)];
}

function renderProfileInfoCards(profile, density = "regular") {
  const departmentSummary = profileDepartmentNames(profile).join(", ") || "None";
  const rotation = latestRotationForProfile(profile.id);
  const nextWorkingDate = datesBetween(todayIso, addDays(todayIso, 30)).find((date) => {
    const schedule = scheduleFor(profile.id, date);
    return schedule.kind === "working" && schedule.id !== "ground";
  });
  const nextWorkingSchedule = nextWorkingDate ? scheduleFor(profile.id, nextWorkingDate) : null;
  const requests = requestsForSummary().filter(r=>r.profileId===profile.id);
  const pendingRequests = requests.filter((request) => request.status === "pending").length;
  return `
    <section class="profile-info-grid ${density}">
      <article class="profile-info-card">
        <div class="profile-card-head"><span>Departments</span><em>${departmentSummary}</em></div>
        <strong>${profile.title}</strong>
        <small>${profile.email}</small><span class="profile-country">${countryFlag(profile.basedIn)}${countryLabel(profile.basedIn)}</span>
      </article>
      <article class="profile-info-card">
        <div class="profile-card-head"><span>Rotation</span><em>${rotation?.effectiveStart || "none"}</em></div>
        <strong>${rotation ? "Weekly pattern active" : "No rotation"}</strong>
        <small>${nextWorkingDate ? `Next work: ${formatDay(nextWorkingDate)} ${formatDate(nextWorkingDate)} - ${nextWorkingSchedule.label}` : "No work days in next 30 days."}</small>
      </article>
      <article class="profile-info-card">
        <div class="profile-card-head"><span>Leave / PTO</span><em>${pendingRequests} pending</em></div>
        <strong class="${profile.remainingVacationDays < 0 ? "annual-negative" : ""}">${profile.remainingVacationDays} days left${profile.remainingVacationDays < 0 ? " · Negative balance" : ""}</strong>
        <small>${requests.length ? `${requests.length} total requests visible.` : "No annual requests yet."}</small>
      </article>
    </section>
    ${renderAnnualHistory(profile)}
    ${renderProfileSpecialLeave(profile)}
  `;
}

function renderPersonMonthCalendar(profile, placement = "drawer") {
  const monthStart = `${ui.calendarMonth}-01`;
  const firstOffset = weekdayIndex(monthStart);
  const monthEnd = `${addMonths(ui.calendarMonth, 1)}-01`;
  const daysInMonth = dateDiff(monthStart, monthEnd);
  const cells = [
    ...Array.from({ length: firstOffset }, () => ""),
    ...Array.from({ length: daysInMonth }, (_, index) => addDays(monthStart, index))
  ];
  const title = parseDate(monthStart).toLocaleDateString("en-US", { month: "long", year: "numeric" });
  const monthSchedules = cells.filter(Boolean).map((date) => scheduleFor(profile.id, date));
  const workingDays = monthSchedules.filter((schedule) => schedule.kind === "working" && schedule.id !== "ground").length;
  const leaveDays = monthSchedules.filter((schedule) => schedule.kind === "leave").length;
  const manualDays = cells.filter(Boolean).filter((date) => isManualOverrideSchedule(scheduleFor(profile.id, date))).length;
  return `
    <section class="person-calendar ${placement}">
      <div class="calendar-head">
        <div>
          <span class="eyebrow">Month View</span>
          <strong>${title}</strong>
        </div>
        <div class="calendar-nav">
          <button type="button" class="icon-button" data-calendar-prev aria-label="Previous month" title="Previous month">${icons.chevron}</button>
          <button type="button" class="ghost" data-calendar-today>Today</button>
          <button type="button" class="icon-button next" data-calendar-next aria-label="Next month" title="Next month">${icons.chevron}</button>
        </div>
      </div>
      <div class="calendar-metrics">
        <span><strong>${workingDays}</strong> work days</span>
        <span><strong>${leaveDays}</strong> leave days</span>
        <span><strong>${manualDays}</strong> manual</span>
      </div>
      <div class="month-grid">
        ${weekDays.map((day) => `<span class="month-weekday">${day}</span>`).join("")}
        ${cells.map((date) => date ? renderCalendarDay(profile, date) : `<span class="month-day empty"></span>`).join("")}
      </div>
      <div class="calendar-legend">
        <span><i class="legend-dot working"></i>Work</span>
        <span><i class="legend-dot off"></i>Off</span>
        <span><i class="legend-dot leave"></i>Leave</span>
        <span><i class="legend-ring"></i>Manual</span>
      </div>
    </section>
  `;
}

function renderCalendarDay(profile, date) {
  const presentation = shiftPresentation(profile, date);
  const schedule = presentation.schedule;
  const pendingVacation = pendingAnnualForWorkingDate(profile.id, date, schedule);
  const approvedVacation = vacationRequestForDate(profile.id, date, "approved");
  const holiday = publicHolidayForProfile(state, profile.id, date);
  const isSelected = ui.drawer?.type === "calendar-day"
    && ui.drawer.profileId === profile.id
    && ui.drawer.date === date;
  const sourceClass = schedule.source.toLowerCase().replace(/\s+/g, "-");
  const dayClass = schedule.id === "ground" ? "away" : schedule.kind;
  const weekendClass = schedule.kind !== "working" && weekdayIndex(date) >= 5 ? "weekend-day" : "";
  const calendarClass = `month-day ${dayClass} ${presentation.visualId} ${sourceClass} ${weekendClass} ${approvedVacation ? "approved-vacation" : ""} ${date === todayIso ? "today" : ""} ${pendingVacation ? "pending" : ""} ${isSelected ? "selected" : ""}`;
  return `
    <button type="button" class="${calendarClass}${holiday ? " holiday-marked" : ""}" data-open-drawer="calendar-day" data-profile-id="${profile.id}" data-date="${date}" aria-pressed="${isSelected}" title="${escapeHtml(presentation.label)} - ${presentation.source}${holiday && !schedule.holidayName ? ` · ${escapeHtml(holiday.name)}` : ""}">
      <span>${parseDate(date).getDate()}</span>
      ${date === todayIso ? `<small class="today-label">Today</small>` : ""}
      <em>${presentation.icon}</em>
      ${pendingVacation ? `<i class="day-marker pending"></i>` : ""}
      ${approvedVacation ? `<i class="day-marker approved"></i>` : ""}
    </button>
  `;
}

function renderTopbar(title, subtitle, action = "") {
  return `
    <header class="topbar">
      <div>
        <span class="eyebrow">Sport360 Scheduler</span>
        <h1>${title}</h1>
        <p>${subtitle}</p>
      </div>
      ${action}
    </header>
  `;
}

function renderDepartmentScheduleRows(department, profiles, renderRow) {
  if (!department) return profiles.map(renderRow).join("");
  const descendants = new Set(descendantDepartmentIds(department.id));
  const teams = assignableDepartments(state).filter(team => descendants.has(team.id));
  if (!teams.length) return profiles.map(renderRow).join("");

  const hybrid = { id: null, name: "Hybrid" };
  const isVideoUnit = department.name.trim().toLowerCase() === "video unit";
  const video = teams.filter(team => team.name.trim().toLowerCase() === "video edit");
  const motion = teams.filter(team => ["motion", "motion graphics"].includes(team.name.trim().toLowerCase()));
  const others = teams.filter(team => !video.includes(team) && !motion.includes(team));
  const sections = isVideoUnit ? [...video, hybrid, ...others, ...motion] : [...teams, hybrid];
  const groups = new Map(sections.map(team => [team.id, { name: team.name, members: [] }]));
  groups.set(undefined, { name: "Other teams", members: [] });
  const teamIds = new Set(teams.map(team => team.id));
  for (const profile of profiles) {
    const assigned = profileTeamIds(state, profile).filter(id => teamIds.has(id));
    const placement = assigned.includes(profile.scheduleGroupDepartmentId)
      ? profile.scheduleGroupDepartmentId : assigned.length > 1 ? null : assigned[0];
    groups.get(placement).members.push(profile);
  }

  return [...groups.values()].filter(({ members }) => members.length).map(({ name, members }) => `
    <div class="schedule-team-divider"><h2>${escapeHtml(name)}</h2></div>
    ${members.map(renderRow).join("")}
  `).join("");
}

function renderScheduler() {
  const dates = datesInRange();
  const [sortBy, direction] = ui.schedulerSort.split("-");
  const positions = ["manager", "lead", "artist"];
  const profiles = schedulerProfiles().sort((a, b) => {
    const positionOrder = positions.indexOf(normalizeHierarchyLevel(a.seniorityLevel)) - positions.indexOf(normalizeHierarchyLevel(b.seniorityLevel));
    const ascending = sortBy === "position" && positionOrder ? positionOrder : a.name.localeCompare(b.name);
    return direction === "desc" ? -ascending : ascending;
  });
  const department = byId(state.departments, ui.selectedDepartmentId);
  if (!department) {
    return renderTopbar("No Departments", "Create at least one department in Supabase before building schedules.", "");
  }
  const actions = `<div class="top-actions scheduler-top-actions">
    ${canManageSystemSettings() && state.lowDaysEnabled && !ui.holidaySelection
      ? '<button class="ghost" data-open-drawer="holidays">Public Holidays</button>'
        + (state.holidaySelectionEnabled ? `<button class="ghost" id="enter-public-holiday">${timeOffUI?.enabled()?'Add holiday':'Enter Public Holiday'}</button>` : "") : ""}
    ${state.lowDaysEnabled && (isAdmin() || isLead()) ? '<button class="ghost" id="scheduler-low-days">Low Days</button>' : ""}
    ${state.eventsEnabled ? '<button class="ghost" data-open-drawer="events">Events</button>' : ""}
  </div>`;

  return `
    ${renderTopbar(department.name, "Hybrid schedule board with employees on rows and dates across the timeline.", actions)}
    ${ui.holidaySelection ? renderHolidaySelectionBar() : ""}
    ${ui.schedulerEditMode ? renderSchedulerEditCommitBar() : ""}
    <section class="scheduler-toolbar" aria-label="Schedule controls">
        <div class="month-corner">
          <select id="department-select" title="Department">
            ${departmentOptions(ui.selectedDepartmentId, { teamNames: true })}
          </select>
          <select id="scheduler-sort" aria-label="Sort people">
            ${[["name-asc", "Name A–Z"], ["name-desc", "Name Z–A"], ["position-asc", "Position ↑"], ["position-desc", "Position ↓"]]
              .map(([value, label]) => `<option value="${value}" ${ui.schedulerSort === value ? "selected" : ""}>${label}</option>`).join("")}
          </select>
        </div>
        <div class="scheduler-month-bar">
          <div class="month-title-control">
            <button class="ghost icon-button" id="month-prev-range" aria-label="Previous range" title="Previous range">${icons.chevron}</button>
            <strong>${schedulerMonthLabel(dates)}</strong>
            <button class="ghost icon-button" id="month-next-range" aria-label="Next range" title="Next range">${icons.chevron}</button>
          </div>
          <div class="schedule-zoom" role="group" aria-label="Schedule zoom">
            <button class="ghost icon-button" id="zoom-out-range" aria-label="Zoom out" title="Zoom out" ${ui.rangeDays === 30 ? "disabled" : ""}>${icons.minus}</button>
            <output aria-label="Schedule zoom level" title="${ui.rangeDays}-day range">${ui.rangeDays === 7 ? "200" : ui.rangeDays === 14 ? "100" : "50"}%</output>
            <button class="ghost icon-button" id="zoom-in-range" aria-label="Zoom in" title="Zoom in" ${ui.rangeDays === 7 ? "disabled" : ""}>${icons.plus}</button>
          </div>
          ${renderDayOffTypeToggle()}
          <button type="button" class="ghost" id="toggle-override-effects" aria-pressed="${!ui.hideOverrideEffects}" title="Show or hide the red override outline and dot">${ui.hideOverrideEffects ? icons.eyeOff : icons.eye}<span>Override Effects</span></button>
          ${!ui.holidaySelection && canManageDepartment(ui.selectedDepartmentId) ? ui.schedulerEditMode ? `
            <button class="primary" id="save-scheduler-edit" ${ui.schedulerLeadDrafts.length ? "" : "disabled"}>${icons.lead} Save</button>
            <button class="ghost" id="cancel-scheduler-edit">${icons.close} Cancel</button>
          ` : `<button class="primary" id="toggle-scheduler-edit">${icons.lead} Edit daily leads</button>` : ""}
          <div class="scheduler-date-actions">
            <button class="ghost month-today-button" id="today-range">Today</button>
            <label class="bar-date-control"><input id="schedule-start-date" aria-label="Schedule start date" type="date" value="${ui.startDate}"></label>
            <button class="ghost" id="month-start-range">${icons.scheduler} Month Start</button>
          </div>
        </div>
    </section>
    <section class="scheduler-shell ${ui.holidaySelection ? "is-selecting-holiday" : ""} ${ui.hideDayOffTypes ? "hide-day-off-types" : ""} ${ui.hideOverrideEffects ? "hide-override-effects" : ""}">
      <div class="schedule-grid ${schedulerRangeClass()} ${ui.schedulerEditMode ? "is-editing" : ""}" style="--days: ${dates.length}">
        ${renderSchedulerWeekBands(dates)}
        <div class="employee-head">
          <span>People</span>
          <strong>${profiles.length} profiles</strong>
        </div>
        ${dates.map((date) => renderDateHead(date, profiles)).join("")}
        ${renderScheduleHolidayRow(dates, profiles)}
        ${renderScheduleEventRow(dates)}
        ${renderDepartmentScheduleRows(department, profiles, (profile) => renderProfileRow(profile, dates))}
      </div>
    </section>
  `;
}

function renderSchedulerEditCommitBar() {
  const stagedChanges = ui.schedulerLeadDrafts.length;
  return `
    <section class="edit-commit-bar scheduler-edit-commit">
      <div>
        <span class="eyebrow">Daily Lead assignments</span>
        <strong>Changes are staged until saved</strong>
        <p>Select a date to choose its lead, or select a star on an available shift. Save to apply.</p>
      </div>
      <div class="edit-commit-actions">
        <span>${stagedChanges} lead ${stagedChanges === 1 ? "change" : "changes"}</span>
      </div>
    </section>
  `;
}

function requestFilterButton(id, label, count) {
  const active = ui.requestFilter === id;
  return `<button class="segment ${active ? "active" : ""}" data-request-filter="${id}" aria-pressed="${active}">${label}<span>${count}</span></button>`;
}

function peopleViewButton(id, label) {
  const active = ui.peopleView === id;
  return `<button class="segment ${active ? "active" : ""}" data-people-view="${id}" aria-pressed="${active}">${label}</button>`;
}

function departmentViewButton(id, label) {
  const active = ui.departmentView === id;
  return `<button class="segment ${active ? "active" : ""}" data-department-view="${id}" aria-pressed="${active}">${label}</button>`;
}

function coverageTargetForDepartment(department) {
  return Number(department?.coverageTarget ?? coverageTargets[department?.id] ?? 1);
}

function renderDateHead(date, profiles) {
  const leads = departmentLeadsForDate(ui.selectedDepartmentId, date);
  const isToday = date === todayIso;
  const leadInfo = missingLeadInfo(ui.selectedDepartmentId, date);
  const selectedOverride = dailyLeadOverrideForDate(ui.selectedDepartmentId, date);
  const leadDepartmentId = selectedOverride ? ui.selectedDepartmentId : leadInfo.items[0]?.department?.id || ui.selectedDepartmentId;
  const canEditLead = ui.schedulerEditMode && canManageDepartment(leadDepartmentId) && editableDate(date) && !isRolePreviewActive();
  const drawerType = canEditLead ? "lead" : "coverage";
  const leadLabel = leads.length > 1
    ? `${leads.length} leads`
    : leads[0]?.profile ? `Lead: ${leads[0].profile.name.split(" ")[0]}` : leadInfo.label || "No lead";
  const holidays = scheduleHolidaysForDate(date, profiles);
  const selected = ui.holidaySelection && profiles.length > 0
    && profiles.filter(profile=>countryEligible(profile,ui.holidaySelection.eligibleCountries)).every((profile) => ui.holidaySelection.cells.has(`${date}/${profile.id}`));
  const action = ui.holidaySelection
    ? `data-holiday-date aria-pressed="${selected}" ${profiles.length ? "" : "disabled"}`
    : `data-open-drawer="${drawerType}" data-department-id="${leadDepartmentId}"`;
  return `
    <button class="date-head ${isToday ? "today" : ""} ${leadInfo.missing ? "lead-missing" : ""} ${isWeekStart(date) ? "week-start" : ""}" ${action} data-date="${date}" aria-label="${formatDay(date)} ${formatDate(date)}${isToday ? ". Today" : ""}. ${ui.holidaySelection ? "Toggle this date for all people shown" : leadLabel}${canEditLead ? ". Edit daily lead" : ""}${holidays.length ? `. Public holidays, ${escapeHtml(holidays.map(h=>h.name).join(", "))}` : ""}">
      <span>${formatDay(date)}${isToday ? `<small>Today</small>` : ""}</span>
      <strong>${formatDate(date)}</strong>
      ${renderStaffingDateMarkers(state,staffingRows([date],[],profiles.map(p=>p.id)))}
      ${canEditLead && !ui.holidaySelection ? `<em class="day-lead-edit-label">${icons.lead} ${leadInfo.missing ? "Pick lead" : "Edit lead"}</em>` : ""}
    </button>
  `;
}

function holidayForDepartment(departmentId, date) {
  return holidaysForDepartment(departmentId, date)[0] || null;
}

function holidaysForDepartment(departmentId, date) {
  const scope = departmentScopeIds(departmentId);
  const profiles = visibleProfiles().filter((profile) => profileBelongsToDepartment(profile, departmentId));
  return (state.publicHolidays || []).filter((holiday) => holiday.date === date && (
    holiday.organizationWide || holiday.departmentIds.some((id) => scope.includes(id))
    || profiles.some((profile) => holidayAppliesToProfile(state, holiday, profile.id))));
}

function scheduleHolidaysForDate(date, profiles) {
  const declarations = timeOffUI?.enabled() ? state.timeOff.announcements : [];
  const declarationIds = new Set(declarations.map(h => h.id));
  // Grant bookings remain on person tiles; they never extend the official timeline.
  const holidays = holidaysForDepartment(ui.selectedDepartmentId, date).filter(h => !declarationIds.has(h.batchId));
  const announced = timeOffUI?.enabled() ? declarations.filter(h => !h.removedAt && h.dates.includes(date)
    && state.timeOff.grants.some(g => g.holidayId === h.id && profiles.some(p => p.id === g.profileId))) : [];
  return [...new Map([...holidays, ...announced.map(h => ({...h, announcement: true}))].map(h => [h.name, h])).values()];
}

function renderScheduleHolidayRow(dates, profiles) {
  const days = dates.map(date => scheduleHolidaysForDate(date, profiles));
  if (!days.some(items => items.length)) return "";
  return `<div class="schedule-holidays-heading">Holidays</div>${dates.map((date, index) => {
    const items = days[index], classes = `schedule-holidays-cell ${isWeekStart(date) ? "week-start" : ""}`;
    if (!items.length) return `<div class="${classes}" aria-hidden="true"></div>`;
    const names = escapeHtml(items.map(h => h.name).join(", "));
    return `<button class="${classes} has-holidays" data-open-drawer="coverage" data-date="${date}" title="${names}"
      aria-label="${formatDay(date)} ${formatDate(date)} holidays: ${names}">${escapeHtml(items[0].name)}${items.length > 1 ? ` <small>+${items.length - 1}</small>` : ""}</button>`;
  }).join("")}`;
}

function renderScheduleEventRow(dates) {
  const events = scopedEvents(departmentScopeIds(ui.selectedDepartmentId), dates[0], dates.at(-1));
  if (!events.length) return "";
  return `<div class="schedule-events-heading">Events</div>${dates.map((date) => {
    const active = events.filter((event) => event.startsOn <= date && event.endsOn >= date);
    const classes = `schedule-events-cell ${isWeekStart(date) ? "week-start" : ""}`;
    if (!active.length) return `<div class="${classes}" aria-hidden="true"></div>`;
    const names = escapeHtml(active.map((event) => event.title).join(", "));
    return `<button class="${classes} has-events" data-open-drawer="coverage" data-date="${date}"
      title="${names}" aria-label="${formatDate(date)} events: ${names}">
      ${escapeHtml(active[0].title)}${active.length > 1 ? ` <small>+${active.length - 1}</small>` : ""}
    </button>`;
  }).join("")}`;
}

function renderProfileRow(profile, dates) {
  return `
    <button class="employee-cell" data-open-drawer="person" data-profile-id="${profile.id}">
      <div class="avatar">${avatar(profile)}</div>
      <div>
        <strong>${profileName(profile)}</strong>
        <span>${escapeHtml(profile.title)}</span>
      </div>
    </button>
    ${dates.map((date) => renderShiftCell(profile, date)).join("")}
  `;
}

function renderShiftCell(profile, date) {
  const status = scheduleFor(profile.id, date);
  const pendingVacation = pendingAnnualForWorkingDate(profile.id, date, status);
  const lead = leadForProfileDate(profile, ui.selectedDepartmentId, date);
  const isDayLead = lead?.profile?.id === profile.id;
  const canAssignLead = ui.schedulerEditMode && canManageDepartment(ui.selectedDepartmentId) && editableDate(date)
    && !isRolePreviewActive() && isScheduleLeadAvailable(status) && !isDayLead;
  const visualId = isDayLead ? "lead" : status.id;
  const icon = isDayLead ? icons.lead : statusIcons[status.id] || icons.scheduler;
  const label = isDayLead ? "Lead" : status.holidayName || displayStatusLabel(status);
  const source = isDayLead ? "Department lead" : displayScheduleSource(status.source);
  const availabilityState = status.id === "ground" ? "state-away" : status.kind === "working" ? "state-working" : "state-off";
  const sourceClass = status.source.toLowerCase().replace(/\s+/g, "-");
  const drawerType = canManageProfileDepartment(profile) && editableDate(date) && !isRolePreviewActive()
    ? "shift"
    : "calendar-day";
  const description = `${escapeHtml(profile.name)}, ${formatDate(date)}, ${escapeHtml(label)}`;
  const action = ui.holidaySelection
    ? `${countryEligible(profile,ui.holidaySelection.eligibleCountries) ? "" : "disabled"} data-holiday-cell aria-pressed="${ui.holidaySelection.cells.has(`${date}/${profile.id}`)}" aria-label="${description}, toggle public holiday"`
    : `data-open-drawer="${drawerType}"${availabilityState === "state-off" ? ` aria-label="${description}"` : ""}`;
  return `
    <button class="shift-cell ${availabilityState} source-${sourceClass} ${pendingVacation ? "has-pending-vacation" : ""} ${isDayLead ? "is-day-lead" : ""} ${canAssignLead ? "can-assign-lead" : ""} ${isWeekStart(date) ? "week-start" : ""} ${visualId}" ${action} data-profile-id="${profile.id}" data-date="${date}" title="${description}">
      <span class="shift-icon">${icon}</span>
      <span class="shift-label">${escapeHtml(label)}</span>
      <small>${source}</small>
      ${pendingVacation ? `<span class="cell-alert">${pendingVacation.timeOff?"Pending time off":"Pending annual"}</span>` : ""}
      ${canAssignLead ? `<span class="assign-lead-action" title="Assign daily lead" data-assign-schedule-lead="${profile.id}" data-date="${date}">${icons.lead}<em>Lead</em></span>` : ""}
    </button>
  `;
}

function renderRequests() {
  if(timeOffUI?.enabled())return timeOffUI.renderRequests();
  if(state.specialLeave.enabled&&ui.requestsTab==="special")return renderSpecialLeavePage();
  const requests = visibleVacationRequests();
  const filteredRequests = ui.requestFilter === "all" ? requests : requests.filter((request) => request.status === ui.requestFilter);
  const canCreateRequest = requestableProfiles().length > 0;
  const pending = requests.filter((request) => request.status === "pending").length;
  const approved = requests.filter((request) => request.status === "approved").length;
  const rejected = requests.filter((request) => request.status === "rejected").length;
  return `
    ${renderTopbar("Annual Requests", `${pending} pending approvals. Approved requests deduct scheduled work days only.`, canCreateRequest ? `<button class="primary" data-open-drawer="request">${icons.plus} New Request</button>` : "")}
    ${renderLeaveRequestTabs()}
    <section class="control-row request-filters">
      ${requestFilterButton("pending", "Pending", pending)}
      ${requestFilterButton("approved", "Approved", approved)}
      ${requestFilterButton("rejected", "Rejected", rejected)}
      ${requestFilterButton("all", "All", requests.length)}
    </section>
    <section class="list-panel">
      ${filteredRequests.length ? filteredRequests.map(renderRequestRow).join("") : `<div class="empty-state compact"><strong>No ${ui.requestFilter} requests</strong><span>Requests will appear here when they match this filter.</span></div>`}
    </section>
  `;
}

function specialLeaveProfiles() {
  return state.profiles.filter(p=>isAdmin()||p.id===currentProfile()?.id||canManageProfileDepartment(p));
}

function renderProfileSpecialLeave(profile) {
  if(!state.specialLeave.enabled||!specialLeaveProfiles().some(p=>p.id===profile.id))return "";
  const requests=state.specialLeave.requests.filter(r=>r.profileId===profile.id).slice(0,3);
  return `<section class="list-panel profile-special-leave"><div class="section-heading"><h2>Special Leave</h2><button class="ghost" data-special-profile="${profile.id}">View requests</button></div>${requests.length?`<div class="special-profile-history">${requests.map(r=>`<div><strong>${escapeHtml(r.typeLabel)}</strong><span>${r.startDate} to ${r.endDate}</span><mark class="${r.status}">${r.status}</mark></div>`).join("")}</div>`:'<p class="hint">No Special Leave requests recorded.</p>'}</section>`;
}

function renderLeaveRequestTabs() {
  if(!state.specialLeave.enabled)return "";
  return `<div class="team-tabs" role="tablist" aria-label="Leave request type">${[["annual","Annual"],["special","Special Leave"]].map(([id,label])=>`<button type="button" role="tab" data-leave-tab="${id}" aria-selected="${ui.requestsTab===id}" tabindex="${ui.requestsTab===id?0:-1}">${label}</button>`).join("")}</div>`;
}

function renderSpecialLeavePage() {
  const profiles=specialLeaveProfiles();
  if(ui.specialPerson&&!profiles.some(p=>p.id===ui.specialPerson))ui.specialPerson="";
  return renderTopbar("Special Leave","Agreed individually · separate from Annual and Sick",profiles.length&&!isRolePreviewActive()?`<button class="primary" data-open-drawer="special-request">${icons.plus} New Special Leave</button>`:"")
    +renderLeaveRequestTabs()+renderSpecialRequests({data:state.specialLeave,profiles,filter:ui.specialFilter,person:ui.specialPerson,renderName:profileName,avatar});
}

function specialLeaveRequestDrawer() {
  if(!state.specialLeave.enabled||isRolePreviewActive())return '<p class="hint">Special Leave is unavailable.</p>';
  const profiles=specialLeaveProfiles();
  if(!profiles.length)return '<p class="hint">No eligible profile is available.</p>';
  const draft=ui.drawer.specialDraft||{profileId:ui.drawer.profileId||currentProfile()?.id||profiles[0].id,typeId:activeSpecialLeaveTypes(state)[0]?.id||"",startDate:todayIso,endDate:todayIso,note:""};
  if(!profiles.some(p=>p.id===draft.profileId))draft.profileId=profiles[0].id;
  ui.drawer.specialDraft=draft;
  return renderSpecialForm({state,profiles,draft,pending:isMutationPending()});
}

function visibleSpecialRequest(id) {
  const request=byId(state.specialLeave.requests,id);
  return request&&specialLeaveProfiles().some(p=>p.id===request.profileId)?request:null;
}

function canManageSpecialRequest(request) {
  const profile=byId(state.profiles,request?.profileId);
  return Boolean(profile&&!isRolePreviewActive()&&(isAdmin()||canManageProfileDepartment(profile))&&editableDate(request.startDate));
}

function specialLeaveDetailDrawer() {
  const request=visibleSpecialRequest(ui.drawer.requestId);
  if(!request)return '<p class="hint">This request is unavailable.</p>';
  const profile=byId(state.profiles,request.profileId),managed=canManageSpecialRequest(request);
  let coverage="";
  if(request.status==="pending"&&managed) {
    const impact=specialLeavePreview(state,profile,request,{recorded:true});
    coverage=`<details class="special-coverage"><summary>Team coverage · ${impact.days} dates</summary>${profileTeamIds(state,profile).filter(canManageDepartment).map(id=>{
      const team=byId(state.departments,id),people=visibleProfiles().filter(p=>profileDepartmentIds(p).includes(id));
      return `<h3>${escapeHtml(team.name)}</h3>${impact.dates.map(date=>{
        const before=coverageForDate(people,date).available,shift=scheduleFor(profile.id,date),after=before-(shift.kind==="working"&&shift.id!=="ground"?1:0);
        return `<p class="hint">${date} · ${before} → ${Math.max(0,after)}${after<coverageTargetForDepartment(team)?" · Below target":""}</p>`;
      }).join("")}`;
    }).join("")}</details>`;
  }
  const staffingDates=request.status==="pending"?specialLeavePreview(state,profile,request,{recorded:true}).dates||[]:request.chargedDates||[];
  return staffingWarnings(staffingDates,request.status==="pending"?staffingDates.map(date=>({profileId:profile.id,date})):[],[profile.id])+renderSpecialDetail({state,request,profile,canDecide:request.status==="pending"&&managed,
    canCancel:!isRolePreviewActive()&&(request.status==="pending"||request.status==="approved"&&managed),pending:isMutationPending(),renderName:profileName,avatar})+coverage;
}

function applySpecialLeaveResult(result) {
  state.specialLeave=result.specialLeave;
  state.scheduleOverrides=state.scheduleOverrides.filter(o=>o.profileId!==result.profileId).concat(result.overrides);
}

function bindSpecialLeaveEvents() {
  const tabs=[...document.querySelectorAll('[data-leave-tab]')];
  const activate=tab=>{ui.requestsTab=tab.dataset.leaveTab;render();document.querySelector(`[data-leave-tab="${ui.requestsTab}"]`)?.focus();};
  tabs.forEach(tab=>{
    tab.addEventListener('click',()=>activate(tab));
    tab.addEventListener('keydown',event=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();activate(event.key==='Home'?tabs[0]:event.key==='End'?tabs.at(-1):tabs.find(t=>t!==tab));}});
  });
  document.querySelectorAll('[data-special-filter]').forEach(button=>button.addEventListener('click',()=>{ui.specialFilter=button.dataset.specialFilter;render();}));
  document.querySelector('#special-person-filter')?.addEventListener('change',event=>{ui.specialPerson=event.target.value;render();});
  const typeForm=document.querySelector('#special-type-form');
  typeForm?.elements.label.addEventListener('input',()=>{ui.specialTypeDraft=typeForm.elements.label.value;});
  typeForm?.addEventListener('submit',async event=>{
    event.preventDefault();if(!isAdmin()||isRolePreviewActive())return;
    const label=typeForm.elements.label.value.trim();ui.specialTypeDraft=label;
    await runMutation('special-type-add',{pending:'Adding Special Leave type...',success:'Special Leave type added.',failure:'The type could not be added.'},async()=>{
      if(dataStore.mode==='demo'){const type=addDemoSpecialType(state,label);audit('special_leave.type_added','special_leave_type',type.id,label);}
      else {const result=await dataStore.addSpecialLeaveType(label);state.specialLeave=result.specialLeave;state.statuses=result.statuses;}
      ui.specialTypeDraft="";await saveState();
    });
  });
  document.querySelectorAll('[data-remove-special-type]').forEach(button=>button.addEventListener('click',async()=>{
    if(!isAdmin()||isRolePreviewActive())return;
    const id=button.dataset.removeSpecialType;
    await runMutation('special-type-remove',{pending:'Removing Special Leave type...',success:'Type removed from new requests. Recorded leave is preserved.',failure:'The type could not be removed.'},async()=>{
      if(dataStore.mode==='demo'){removeDemoSpecialType(state,id);audit('special_leave.type_removed','special_leave_type',id,'Removed from new requests');}
      else {const result=await dataStore.removeSpecialLeaveType(id);state.specialLeave=result.specialLeave;state.statuses=result.statuses;}
      await saveState();
    });
  }));
  const form=document.querySelector('#special-request-form');
  if(form) {
    const capture=()=>Object.fromEntries(new FormData(form));
    const update=()=>{
      if(isMutationPending())return;
      const draft=capture();ui.drawer.specialDraft=draft;
      const profile=byId(state.profiles,draft.profileId),impact=specialLeavePreview(state,profile,draft);
      document.querySelector('#special-request-impact').innerHTML=renderSpecialImpact(state,profile,draft);
      document.querySelector('#submit-special-request').disabled=Boolean(impact.error);
    };
    bindDateRange(form,'startDate','endDate',update);
    form.addEventListener('input',update);form.addEventListener('change',update);
    form.addEventListener('submit',async event=>{
      event.preventDefault();if(isRolePreviewActive())return;
      const input=capture();ui.drawer.specialDraft=input;
      if(!specialLeaveProfiles().some(p=>p.id===input.profileId))return;
      const impact=specialLeavePreview(state,byId(state.profiles,input.profileId),input);
      if(impact.error){notify(impact.error,'error');return;}
      await runMutation('special-submit',{pending:'Submitting Special Leave…',success:'Special Leave submitted. Annual and Sick balances are unchanged.',failure:'The request could not be submitted.'},async()=>{
        let requestId;
        if(dataStore.mode==='demo'){const request=submitDemoSpecialLeave(state,input);requestId=request.id;audit('special_leave.requested','special_leave_request',requestId,`${input.typeId}: ${input.startDate} to ${input.endDate}`);}
        else {const result=await dataStore.submitSpecialLeave(input);applySpecialLeaveResult(result);requestId=result.requestId;}
        await saveState();ui.drawer={type:'special-detail',requestId};
      });
    });
  }
  document.querySelectorAll('[data-special-decision]').forEach(button=>button.addEventListener('click',async()=>{
    const request=visibleSpecialRequest(ui.drawer.requestId),decision=button.dataset.specialDecision;
    if(!request||isRolePreviewActive()||(decision!=='cancelled'||request.status==='approved')&&!canManageSpecialRequest(request))return;
    let assignments=[];
    if(decision==='approved') {
      const profile=byId(state.profiles,request.profileId);
      const impact=specialLeavePreview(state,profile,request,{recorded:true});
      if(impact.error){notify(impact.error,'error');return;}
      assignments=assignedLeadDatesForProfile(profile.id,impact.dates);
    }
    await runMutation('special-decision',{pending:'Updating Special Leave…',success:`Special Leave ${decision}. Annual and Sick balances are unchanged.`,failure:'The request could not be updated.'},async()=>{
      if(dataStore.mode==='demo'){decideDemoSpecialLeave(state,request.id,decision);audit(`special_leave.${decision}`,'special_leave_request',request.id,`${request.startDate} to ${request.endDate}`);}
      else applySpecialLeaveResult(await dataStore.decideSpecialLeave(request.id,decision));
      await saveState();const detail={type:'special-detail',requestId:request.id};
      if(assignments.length)openLeadReplacement(assignments,detail);else ui.drawer=detail;
    });
  }));
  document.querySelectorAll('[data-special-profile]').forEach(button=>button.addEventListener('click',()=>{
    ui.activeView='requests';ui.requestsTab='special';ui.specialPerson=button.dataset.specialProfile;ui.specialFilter='all';ui.drawer=null;render();
  }));
}

function renderRequestRow(request) {
  const profile = byId(state.profiles, request.profileId);
  const department = byId(state.departments, profile.departmentId);
  const days = request.status === "pending" ? workdayCount(profile.id, request.startDate, request.endDate) : request.deductedDays;
  return `
    <button class="request-row" data-open-drawer="request-detail" data-request-id="${request.id}">
      <div class="avatar">${avatar(profile)}</div>
      <div>
        <strong>${profileName(profile)}</strong>
        <span>${department?.name || "Unassigned"} · ${request.startDate} to ${request.endDate}</span>
      </div>
      <mark class="${request.status}">${request.status}</mark>
      <em>${days} work days</em>
    </button>
  `;
}

function renderPeople() {
  const scopedProfiles = visibleProfiles();
  const profiles = ui.peopleDepartmentId === "all"
    ? scopedProfiles
    : scopedProfiles.filter((profile) => profileDepartmentIds(profile).includes(ui.peopleDepartmentId));
  const departments = visibleDepartments();
  const action = `
    <div class="top-actions">
      <div class="people-view-switch">
        ${peopleViewButton("default", "Default")}
        ${peopleViewButton("kanban", "Kanban")}
        ${peopleViewButton("list", "List")}
        ${peopleViewButton("tiles", "Tiles")}
      </div>
      <select id="people-department-select">
        <option value="all" ${ui.peopleDepartmentId === "all" ? "selected" : ""}>All departments</option>
        ${departments.map((department) => `<option value="${department.id}" ${ui.peopleDepartmentId === department.id ? "selected" : ""}>${departmentLabel(department)}</option>`).join("")}
      </select>
      ${canManageProfiles() ? `<button class="primary" data-open-drawer="profile">${icons.plus} New Profile</button>` : ""}
    </div>
  `;
  return `
    ${renderTopbar("People", "Review new account profiles, then link them to an existing employee or create an unassigned profile.", action)}
    ${renderPendingOnboarding()}
    ${renderPeopleView(profiles)}
  `;
}

function renderTeam() {
  const departments = visibleDepartments();
  const selectedDepartment = ui.peopleDepartmentId === "all"
    ? null
    : departments.find((department) => department.id === ui.peopleDepartmentId) || null;
  const profiles = selectedDepartment
    ? visibleProfiles().filter((profile) => profileBelongsToDepartment(profile, selectedDepartment.id))
    : visibleProfiles();
  const hierarchySection = {
    id: selectedDepartment?.id || "all-team",
    name: selectedDepartment?.name || "All teams",
    meta: `${profiles.length} ${profiles.length === 1 ? "person" : "people"}`,
    profiles
  };
  const levels = [
    ["manager", "Manager"],
    ["lead", "Lead"],
    ["artist", "Artist"]
  ];
  const showAlerts = state.lowDaysEnabled && (isAdmin() || isLead());
  const activeTab = !showAlerts && ui.teamTab === "alerts" ? "hierarchy" : ui.teamTab;
  const teamCredits = showAlerts ? teamLowDayCredits(profiles) : [];
  const alertTeams = selectedDepartment ? departments.filter((team) => departmentScopeIds(selectedDepartment.id).includes(team.id)) : departments;
  const holidayAlerts = showAlerts ? unevenHolidayAllocations(alertTeams, profiles) : [];
  const annualAlerts = showAlerts ? negativeAnnualBalances(profiles) : [];
  const alertCount = annualAlerts.length + teamCredits.filter((credit) => ["due", "overdue"].includes(lowDayStatus(credit))).length + holidayAlerts.length;
  const panelMotion = ui.teamTabAnimate ? " team-panel-enter" : "";
  ui.teamTabAnimate = false;
  const actions = `
    <div class="top-actions team-top-actions">
      <select id="team-department-select" aria-label="Team department">
        <option value="all" ${selectedDepartment ? "" : "selected"}>All teams</option>
        ${departments.map((department) => `<option value="${department.id}" ${department.id === selectedDepartment?.id ? "selected" : ""}>${departmentLabel(department)}</option>`).join("")}
      </select>
      ${canManageProfiles() ? `<button class="primary" data-open-drawer="profile">${icons.plus} New Profile</button>` : ""}
      ${canManageDepartments() ? `<button class="ghost" data-open-drawer="department">${icons.plus} New Department</button>` : ""}
    </div>
  `;
  return `
    ${renderTopbar("Team", "People, hierarchy, and departments in one operational workspace.", actions)}
    ${renderPendingOnboarding()}
    <section class="team-workspace">
      <details class="team-department-picker" ${ui.teamDepartmentsOpen ? "open" : ""}>
        <summary>${icons.departments}<span>Browse departments</span><strong>${escapeHtml(selectedDepartment?.name || "All teams")}</strong>${icons.chevron}</summary>
        <div class="team-department-browser">${renderTeamDepartmentTree(departments, selectedDepartment?.id)}</div>
      </details>
      <div class="team-workspace-main">
        ${renderTeamDepartmentOverview(selectedDepartment, departments, profiles)}
        <div class="team-tabs" role="tablist" aria-label="Team workspace">
          <button role="tab" id="team-hierarchy-tab" data-team-tab="hierarchy" aria-selected="${activeTab === "hierarchy"}" aria-controls="team-hierarchy-panel" tabindex="${activeTab === "hierarchy" ? 0 : -1}">${icons.hierarchy || icons.people}Hierarchy</button>
          <button role="tab" id="team-directory-tab" data-team-tab="directory" aria-selected="${activeTab === "directory"}" aria-controls="team-directory-panel" tabindex="${activeTab === "directory" ? 0 : -1}">${icons.people}Directory</button>
          ${showAlerts ? `<button role="tab" id="team-alerts-tab" data-team-tab="alerts" aria-selected="${activeTab === "alerts"}" aria-controls="team-alerts-panel" tabindex="${activeTab === "alerts" ? 0 : -1}">${icons.activity}Alerts${alertCount ? ` <span class="low-day-alert-count">${alertCount}</span>` : ""}</button>` : ""}
        </div>
        ${activeTab === "hierarchy" ? `<section class="team-structure-panel${panelMotion}" id="team-hierarchy-panel" role="tabpanel" aria-labelledby="team-hierarchy-tab">
          <div class="team-section-head">
            <div>
              <span class="eyebrow">Hierarchy</span>
              <h2 id="team-structure-title">Team structure</h2>
            </div>
            <span>${hierarchySection.meta}</span>
          </div>
          <div class="hierarchy-board compact">
            ${renderHierarchyDepartment(hierarchySection, levels)}
          </div>
          ${profiles.some(canEditHierarchy) && !isRolePreviewActive() ? `<p class="hint hierarchy-edit-hint">Drag between positions, or use a person's position menu. Structure changes are limited to Admin and team managers with Lead access.</p>` : ""}
        </section>` : activeTab === "alerts" ? renderTeamAlerts(teamCredits, holidayAlerts, panelMotion, annualAlerts) : `<section class="team-directory-panel${panelMotion}" id="team-directory-panel" role="tabpanel" aria-labelledby="team-directory-tab">
          <div class="team-section-head">
            <div>
              <span class="eyebrow">People</span>
              <h2 id="team-directory-title">Directory</h2>
            </div>
            <div class="people-view-switch" aria-label="People view">
              ${peopleViewButton("default", "Default")}${peopleViewButton("kanban", "Kanban")}${peopleViewButton("list", "List")}${peopleViewButton("tiles", "Tiles")}
            </div>
          </div>
          ${renderPeopleView(profiles)}
        </section>`}
      </div>
    </section>
  `;
}

function renderTeamDepartmentTree(departments, selectedId) {
  const ids = new Set(departments.map(row => row.id));
  const visited = new Set();
  const renderNode = department => {
    if (visited.has(department.id)) return "";
    visited.add(department.id);
    const children = departments.filter(row => row.parentDepartmentId === department.id && !visited.has(row.id));
    const collapsed = ui.collapsedTeamDepartmentIds.includes(department.id);
    const childTree = children.map(renderNode).join("");
    return `<li data-team-tree-node="${department.id}">
      <div class="team-tree-row">
        ${children.length ? `<button class="team-tree-toggle" data-team-collapse="${department.id}" aria-label="${collapsed ? "Expand" : "Collapse"} ${escapeHtml(department.name)}" aria-expanded="${!collapsed}" aria-controls="team-children-${department.id}">${icons.chevron}</button>` : `<span class="team-tree-spacer" aria-hidden="true"></span>`}
        <button class="team-department-option ${department.id === selectedId ? "active" : ""}" data-team-department="${department.id}" title="${escapeHtml(department.name)}" aria-pressed="${department.id === selectedId}"><span>${escapeHtml(department.name)}</span><strong>${departmentStats(department).members.length}</strong></button>
      </div>
      ${children.length ? `<ul id="team-children-${department.id}" ${collapsed ? "hidden" : ""}>${childTree}</ul>` : ""}
    </li>`;
  };
  const roots = departments.filter(row => !ids.has(row.parentDepartmentId));
  const tree = roots.map(renderNode).join("") + departments.filter(row => !visited.has(row.id)).map(renderNode).join("");
  return `<nav class="team-department-tree" aria-label="Department structure">
    <div class="team-tree-row">
      <button class="team-tree-toggle" data-team-collapse="all" aria-label="${ui.teamTreeCollapsed ? "Expand" : "Collapse"} all departments" aria-expanded="${!ui.teamTreeCollapsed}" aria-controls="team-department-tree-root">${icons.chevron}</button>
      <button class="team-department-option ${selectedId ? "" : "active"}" data-team-department="all" aria-pressed="${!selectedId}"><span>All teams</span><strong>${visibleProfiles().length}</strong></button>
    </div>
    <ul id="team-department-tree-root" ${ui.teamTreeCollapsed ? "hidden" : ""}>${tree}</ul>
  </nav>`;
}

function selectTeamDepartment(id) {
  ui.peopleDepartmentId = id;
  ui.departmentFocusId = id === "all" ? visibleDepartments()[0]?.id || "" : id;
  if (id !== "all") {
    ui.teamTreeCollapsed = false;
    const visible = visibleDepartments();
    const seen = new Set();
    let node = byId(visible, id);
    while (node?.parentDepartmentId && !seen.has(node.id)) {
      seen.add(node.id);
      ui.collapsedTeamDepartmentIds = ui.collapsedTeamDepartmentIds.filter(parent => parent !== node.parentDepartmentId);
      node = byId(visible, node.parentDepartmentId);
    }
  }
  render();
}

function teamJobTitle(profile) {
  return profile.title === "Pending assignment" || !profile.title ? "Job title not set" : profile.title;
}

function renderTeamDepartmentOverview(department, departments, profiles) {
  if (!department) {
    const pending = requestsForSummary().filter((request) => request.status === "pending").length;
    const unassigned = profiles.filter((profile) => !profileDepartmentIds(profile).length).length;
    return `
      <article class="team-overview-card">
        <div>
          <span class="eyebrow">Organization</span>
          <h2>Sport360 team</h2>
          <p>Choose a department to manage its members, structure, schedule, and details without leaving this workspace.</p>
        </div>
        <div class="team-overview-stats">
          <span><strong>${profiles.length}</strong> people</span>
          <span><strong>${departments.length}</strong> departments</span>
          <span><strong>${pending}</strong> pending requests</span>
          <span><strong>${unassigned}</strong> unassigned</span>
        </div>
      </article>
    `;
  }
  const stats = departmentStats(department);
  const parent = byId(state.departments, department.parentDepartmentId);
  const children = childDepartmentsOf(department.id);
  return `
    <article class="team-overview-card focused">
      <div class="team-overview-copy">
        <span class="eyebrow">${parent ? "Sub-department" : "Department"}</span>
        <h2>${department.name}</h2>
        <p>${parent ? `Part of ${parent.name}.` : children.length ? `${children.length} connected sub-${children.length === 1 ? "department" : "departments"}.` : "Independent department."} ${departmentStructureSummary(stats.members)}.</p>
      </div>
      <div class="team-overview-actions">
        <button class="ghost" data-open-drawer="department-detail" data-department-id="${department.id}">${canManageDepartments() ? "Edit department" : "View department"}</button>
        ${canManageDepartmentMembers(department.id) ? `<button class="ghost" data-create-member="${department.id}">${icons.plus} Member</button>` : ""}
        <button class="ghost" data-go-department="${department.id}">Schedule</button>
        <button class="ghost" data-go-rotations="${department.id}">Rotations</button>
      </div>
      <div class="team-overview-stats">
        <span><strong>${stats.members.length}</strong> members</span>
        <span><strong>${stats.target}</strong> coverage target</span>
        <span><strong>${stats.pendingRequests}</strong> pending requests</span>
        <span><strong>${stats.unclaimed}</strong> unclaimed</span>
      </div>
      ${children.length ? `
        <div class="team-child-departments">
          <span>Sub-departments</span>
          ${children.map((child) => `<button type="button" data-team-department="${child.id}">${child.name}</button>`).join("")}
        </div>
      ` : ""}
    </article>
  `;
}

function renderPendingOnboarding() {
  if (!canManageProfiles()) return "";
  const submissions = (state.onboardingSubmissions || []).filter((submission) => submission.status === "pending");
  if (!submissions.length) return "";
  return `
    <section class="onboarding-queue" aria-labelledby="onboarding-queue-title">
      <div class="onboarding-queue-head">
        <div>
          <span class="eyebrow">Account Setup</span>
          <h2 id="onboarding-queue-title">Pending profiles</h2>
        </div>
        <mark>${submissions.length}</mark>
      </div>
      <div class="onboarding-queue-list">
        ${submissions.map((submission) => `
          <article class="onboarding-row">
            <div class="avatar">${avatar(submission)}</div>
            <div class="onboarding-row-identity">
              <strong>${escapeHtml(submission.name)}</strong>
              <span>${escapeHtml(submission.email)}</span>
            </div>
            <span class="onboarding-row-date">Submitted ${formatDateTime(submission.createdAt)}</span>
            <button class="ghost" data-open-drawer="onboarding" data-onboarding-user-id="${submission.userId}">Review</button>
          </article>
        `).join("")}
      </div>
    </section>
  `;
}

function renderPeopleView(profiles) {
  const selectedDepartment = ui.peopleDepartmentId === "all" ? null : byId(state.departments, ui.peopleDepartmentId);
  if (ui.peopleView === "kanban") return renderPeopleKanban(profiles, selectedDepartment);
  if (ui.peopleView === "list") return renderPeopleList(profiles);
  if (ui.peopleView === "tiles") return renderPeopleTiles(profiles);
  return renderPeopleDepartmentGroups(profiles, selectedDepartment);
}

function renderPeopleDepartmentGroups(profiles, selectedDepartment = null) {
  const departments = selectedDepartment ? [selectedDepartment] : visibleDepartments();
  const groups = departments.map((department) => renderPeopleGroup(
    department?.name || "Department",
    profiles.filter((profile) => profileBelongsToDepartment(profile, department?.id)),
    department
  ));
  const unassigned = profiles.filter((profile) => !profileDepartmentIds(profile).some((id) => byId(state.departments, id)));
  if (!selectedDepartment && unassigned.length) groups.push(renderPeopleGroup("Unassigned", unassigned));
  return `<section class="people-department-stack">${groups.join("")}</section>`;
}

function peopleGroupsForView(profiles, selectedDepartment = null) {
  const departments = selectedDepartment ? [selectedDepartment] : visibleDepartments();
  const groups = departments.map((department) => ({
    id: department?.id || "department",
    label: department?.name || "Department",
    department,
    profiles: profiles.filter((profile) => profileBelongsToDepartment(profile, department?.id))
  }));
  if (!selectedDepartment) {
    const unassigned = profiles.filter((profile) => !profileDepartmentIds(profile).some((id) => byId(state.departments, id)));
    if (unassigned.length) groups.push({ id: "unassigned", label: "Unassigned", department: null, profiles: unassigned });
  }
  return groups;
}

function renderPeopleKanban(profiles, selectedDepartment = null) {
  const groups = peopleGroupsForView(profiles, selectedDepartment);
  return `
    <section class="people-kanban">
      ${groups.map((group) => `
        <article class="people-kanban-column">
          <div class="people-kanban-head">
            <strong>${group.label}</strong>
            <mark>${group.profiles.length}</mark>
          </div>
          <div class="people-kanban-list">
            ${group.profiles.length ? group.profiles.map((profile) => renderPersonKanbanCard(profile, group.department)).join("") : `<div class="empty-state compact"><strong>No people</strong><span>Empty department.</span></div>`}
          </div>
        </article>
      `).join("")}
    </section>
  `;
}

function renderPeopleList(profiles) {
  return `
    <section class="people-list-view">
      ${profiles.length ? profiles.map(renderPersonListRow).join("") : `<div class="empty-state compact"><strong>No people</strong><span>No profiles match this filter.</span></div>`}
    </section>
  `;
}

function renderPeopleTiles(profiles) {
  return `
    <section class="people-tile-grid">
      ${profiles.length ? profiles.map(renderPersonTile).join("") : `<div class="empty-state compact"><strong>No people</strong><span>No profiles match this filter.</span></div>`}
    </section>
  `;
}

function renderPeopleGroup(label, profiles, department = null) {
  return `
    <section class="people-department-group">
      <div class="people-department-head">
        <div>
          <span class="eyebrow">Department</span>
          <strong>${label}</strong>
        </div>
        <mark>${profiles.length} ${profiles.length === 1 ? "person" : "people"}</mark>
      </div>
      ${profiles.length ? `
        <div class="people-grid">
          ${profiles.map((profile) => renderPersonCard(profile, department)).join("")}
        </div>
      ` : `<div class="empty-state compact"><strong>No people here</strong><span>Add a member or assign an unassigned profile.</span></div>`}
    </section>
  `;
}

function renderPersonCard(profile, department = byId(state.departments, profile.departmentId)) {
  return `
    <button class="person-card" data-open-drawer="person" data-profile-id="${profile.id}">
      <div class="avatar large">${avatar(profile)}</div>
      <strong>${profileName(profile)}</strong>
      <span>${escapeHtml(teamJobTitle(profile))}</span>
      <em class="department-name">${escapeHtml(profileDepartmentNames(profile).join(" · ") || "Unassigned")}</em>
      <mark class="${profile.userId ? "claimed" : "unclaimed"}">${profile.userId ? roleForProfile(profile) : "Unclaimed"}</mark>
    </button>
  `;
}

function renderPersonKanbanCard(profile, department = byId(state.departments, profile.departmentId)) {
  return `
    <button class="person-kanban-card" data-open-drawer="person" data-profile-id="${profile.id}">
      <div class="avatar">${avatar(profile)}</div>
      <div>
        <strong>${profileName(profile)}</strong>
        <span>${escapeHtml(teamJobTitle(profile))}</span>
      </div>
      <mark class="${profile.userId ? "claimed" : "unclaimed"}">${profile.userId ? roleForProfile(profile) : "Unclaimed"}</mark>
    </button>
  `;
}

function renderPersonListRow(profile) {
  const department = byId(state.departments, profile.departmentId);
  return `
    <button class="person-list-row" data-open-drawer="person" data-profile-id="${profile.id}">
      <div class="avatar">${avatar(profile)}</div>
      <div class="person-list-name">
        <strong>${profileName(profile)}</strong>
        <span>${profile.email}</span>
      </div>
      <span>${escapeHtml(teamJobTitle(profile))}</span>
      <em>${escapeHtml(profileDepartmentNames(profile).join(" · ") || "Unassigned")}</em>
      <mark class="${profile.userId ? "claimed" : "unclaimed"}">${profile.userId ? roleForProfile(profile) : "Unclaimed"}</mark>
      <small>${profile.remainingVacationDays}/${profile.yearlyVacationDays} days</small>
    </button>
  `;
}

function renderPersonTile(profile) {
  const department = byId(state.departments, profile.departmentId);
  return `
    <button class="person-tile" data-open-drawer="person" data-profile-id="${profile.id}">
      <div class="avatar">${avatar(profile)}</div>
      <div>
        <strong>${profileName(profile)}</strong>
        <span>${escapeHtml(teamJobTitle(profile))}</span>
      </div>
      <em>${escapeHtml(profileDepartmentNames(profile).join(" · ") || "Unassigned")}</em>
    </button>
  `;
}

function renderDepartments() {
  const dates = datesInRange();
  const ordered = orderedDepartments();
  const focusedDepartment = departmentFocusDepartment(ordered);
  return `
    ${renderTopbar("Departments", "Create departments, review team size, and jump into each schedule.", canManageDepartments() ? `<button class="primary" data-open-drawer="department">${icons.plus} New Department</button>` : "")}
    <section class="control-row people-view-switch">
      ${departmentViewButton("tiles", "Focus")}
      ${departmentViewButton("details", "Details")}
    </section>
    <section class="${ui.departmentView === "details" ? "department-details-list" : "department-focus-view"}">
      ${ui.departmentView === "details"
        ? ordered.map(({ department, depth }) => renderDepartmentDetailRow(department, dates, depth)).join("")
        : renderDepartmentFocusView(ordered, focusedDepartment, dates)}
      <template>
      ${visibleDepartments().map((department) => {
        const members = visibleProfiles().filter((profile) => profileDepartmentIds(profile).includes(department.id));
        const leadCount = dates.filter((date) => departmentLeadForDate(department.id, date).profile).length;
        return `
          <button class="metric-card" data-open-drawer="department-detail" data-department-id="${department.id}">
            <span class="eyebrow">${department.name}</span>
            <strong>${members.length}</strong>
            <p>${coverageTargetForDepartment(department)} coverage target · ${leadCount}/${dates.length} leads this view</p>
          </button>
        `;
      }).join("")}
      </template>
    </section>
  `;
}

function departmentFocusDepartment(ordered = orderedDepartments()) {
  const focused = byId(state.departments, ui.departmentFocusId);
  if (focused) return focused;
  const fallback = ordered[0]?.department || state.departments[0];
  ui.departmentFocusId = fallback?.id || "";
  return fallback;
}

function departmentStats(department, dates = datesInRange()) {
  const members = visibleProfiles().filter((profile) => isAdmin()
    ? profileBelongsToDepartment(profile, department.id)
    : profileDepartmentIds(profile).includes(department.id));
  const leadCount = dates.reduce((count, date) => count + departmentLeadsForDate(department.id, date).length, 0);
  const pendingRequests = requestsForSummary().filter((request) => {
    const profile = byId(state.profiles, request.profileId);
    return profile && profileBelongsToDepartment(profile, department.id) && request.status === "pending";
  }).length;
  const rotations = state.rotationVersions.filter((rotation) => members.some((profile) => profile.id === rotation.profileId)).length;
  const unclaimed = members.filter((profile) => !profile.userId).length;
  return { members, leadCount, pendingRequests, rotations, unclaimed, target: coverageTargetForDepartment(department) };
}

function departmentStructureSummary(members) {
  const labels = {
    manager: ["manager", "managers"],
    lead: ["lead", "leads"],
    artist: ["artist", "artists"]
  };
  return seniorityLevels
    .map(([id]) => {
      const count = members.filter((profile) => normalizeHierarchyLevel(profile.seniorityLevel) === id).length;
      return count ? `${count} ${labels[id][count === 1 ? 0 : 1]}` : "";
    })
    .filter(Boolean)
    .join(" · ") || "No structure";
}

function renderDepartmentFocusView(ordered, focusedDepartment, dates) {
  if (!focusedDepartment) {
    return `<div class="empty-state">No departments yet.</div>`;
  }
  return `
    <div class="department-focus-picker" aria-label="Departments">
      ${ordered.map(({ department, depth }) => renderDepartmentFocusTab(department, dates, depth)).join("")}
    </div>
    ${renderDepartmentFocusPanel(focusedDepartment, dates)}
  `;
}

function renderDepartmentFocusTab(department, dates, depth = 0) {
  const stats = departmentStats(department, dates);
  const parent = byId(state.departments, department.parentDepartmentId);
  const active = department.id === ui.departmentFocusId;
  return `
    <button class="department-focus-tab ${active ? "active" : ""} ${parent ? "is-child" : ""}" style="--department-depth: ${depth}" data-department-focus="${department.id}">
      <span>${parent ? "Sub-dept" : "Department"}</span>
      <strong>${department.name}</strong>
      <em>${stats.members.length} people</em>
    </button>
  `;
}

function renderDepartmentFocusPanel(department, dates) {
  const stats = departmentStats(department, dates);
  const children = childDepartmentsOf(department.id);
  const parent = byId(state.departments, department.parentDepartmentId);
  const sortedMembers = [...stats.members].sort((a, b) => a.name.localeCompare(b.name));
  const visibleMembers = sortedMembers.slice(0, 12);
  const hiddenMemberCount = Math.max(0, sortedMembers.length - visibleMembers.length);
  const structure = departmentStructureSummary(stats.members);
  return `
    <article class="department-focus-panel">
      <header class="department-focus-head">
        <div>
          <span class="department-kind">${parent ? "Sub-department" : "Department"}</span>
          <h2>${department.name}</h2>
          <p>${parent ? parent.name : children.length ? `${children.length} child ${children.length === 1 ? "department" : "departments"}` : "Top-level department"}</p>
        </div>
        <div class="department-focus-actions">
          <button type="button" class="ghost" data-open-drawer="department-detail" data-department-id="${department.id}">${canManageDepartments() ? "Edit details" : "View details"}</button>
          ${canManageDepartmentMembers(department.id) ? `<button type="button" class="ghost" data-create-member="${department.id}">${icons.plus} Member</button>` : ""}
        </div>
      </header>
      <div class="department-focus-body">
        <div class="department-focus-stats">
          <span><strong>${stats.members.length}</strong> members</span>
          <span><strong>${stats.target}</strong> target</span>
          <span class="structure"><strong>${structure}</strong> structure</span>
          <span><strong>${stats.pendingRequests}</strong> pending</span>
        </div>
        <section class="department-focus-members">
          <div class="department-focus-section-title">
            <strong>People</strong>
            <span>${stats.members.length}</span>
          </div>
          <div class="department-focus-member-list">
            ${visibleMembers.length ? visibleMembers.map((profile) => `
              <button type="button" data-open-drawer="person" data-profile-id="${profile.id}">
                <div class="avatar">${avatar(profile)}</div>
                <strong>${profileName(profile)}</strong>
                ${normalizeHierarchyLevel(profile.seniorityLevel) === "manager" ? `<span class="department-manager-icon" title="Manager">${icons.lead}</span>` : ""}
              </button>
            `).join("") : `<p>No people in this department.</p>`}
          </div>
          ${hiddenMemberCount ? `<p class="department-focus-more">+${hiddenMemberCount} more</p>` : ""}
        </section>
        <div class="department-focus-lower">
          <section>
            <div class="department-focus-section-title">
              <strong>Sub-departments</strong>
              <span>${children.length}</span>
            </div>
            <div class="department-focus-children">
              ${children.length ? children.map((child) => {
                const childStats = departmentStats(child, dates);
                return `
                  <button type="button" data-department-focus="${child.id}">
                    <strong>${child.name}</strong>
                    <span>${childStats.members.length} people</span>
                  </button>
                `;
              }).join("") : `<p>No child departments.</p>`}
            </div>
          </section>
          <section>
            <div class="department-focus-section-title">
              <strong>Current view</strong>
              <span>${dates.length} days</span>
            </div>
            <div class="department-focus-summary">
              <span>${stats.unclaimed} unclaimed profiles</span>
              <span>${stats.rotations} rotation versions</span>
              <span>${structure}</span>
            </div>
          </section>
        </div>
      </div>
    </article>
  `;
}

function renderDepartmentCard(department, dates, depth = 0) {
  const stats = departmentStats(department, dates);
  const children = childDepartmentsOf(department.id);
  const parent = byId(state.departments, department.parentDepartmentId);
  const isSubDepartment = Boolean(parent);
  const isExpanded = ui.expandedDepartmentIds.includes(department.id);
  const compactClass = isSubDepartment && !isExpanded ? "is-compact" : "";
  const compactSubDepartment = isSubDepartment && !isExpanded;
  return `
    <article class="department-card ${depth ? "sub-department-card" : children.length ? "parent-department-card" : ""} ${compactClass}" style="--department-depth: ${depth}">
      <button class="department-card-main" data-open-drawer="department-detail" data-department-id="${department.id}">
        <div class="department-card-head">
          <span class="department-kind">${parent ? "Sub-dept" : "Department"}</span>
          <strong>${department.name}</strong>
          ${parent ? `<em>${parent.name}</em>` : children.length ? `<em>${children.length} child ${children.length === 1 ? "department" : "departments"}</em>` : ""}
        </div>
        ${compactSubDepartment ? `
          <div class="department-compact-line">
            <span>${stats.members.length} people</span>
            <span>${stats.target} target</span>
          </div>
        ` : `
          <div class="department-card-stats">
            <span><strong>${stats.members.length}</strong> members</span>
            <span><strong>${stats.target}</strong> target</span>
            <span><strong>${stats.leadCount}/${dates.length}</strong> leads</span>
            <span><strong>${stats.pendingRequests}</strong> pending</span>
          </div>
          <p>${children.length ? `${children.length} sub-${children.length === 1 ? "department" : "departments"} - ` : ""}${stats.unclaimed} unclaimed profiles - ${stats.rotations} rotation versions</p>
        `}
        ${children.length && !compactSubDepartment ? `
          <div class="department-child-strip">
            ${children.map((child) => {
              const childStats = departmentStats(child, dates);
              return `<span><strong>${child.name}</strong><small>${childStats.members.length} members</small></span>`;
            }).join("")}
          </div>
        ` : ""}
      </button>
      <div class="department-card-actions">
        ${isSubDepartment ? `<button type="button" class="ghost compact-toggle" data-toggle-department-card="${department.id}">${isExpanded ? "Collapse" : "Expand"}</button>` : ""}
        ${canManageDepartmentMembers(department.id) ? `<button type="button" class="ghost" data-create-member="${department.id}">${icons.plus} Member</button>` : ""}
      </div>
    </article>
  `;
}

function renderDepartmentDetailRow(department, dates, depth = 0) {
  const stats = departmentStats(department, dates);
  const children = childDepartmentsOf(department.id);
  const parent = byId(state.departments, department.parentDepartmentId);
  return `
    <button class="department-detail-row ${depth ? "is-child" : ""}" style="--department-depth: ${depth}" data-open-drawer="department-detail" data-department-id="${department.id}">
      <div class="department-tree-name">
        <span class="tree-rail"></span>
        <div>
          <em>${parent ? `${parent.name} /` : "Top level"}</em>
          <strong>${department.name}</strong>
        </div>
      </div>
      <span><strong>${stats.members.length}</strong> members</span>
      <span><strong>${stats.target}</strong> target</span>
      <span><strong>${stats.leadCount}/${dates.length}</strong> leads</span>
      <span><strong>${children.length}</strong> sub-depts</span>
      <small>${stats.unclaimed} unclaimed - ${stats.rotations} rotation versions</small>
    </button>
  `;
}

function renderDayOffTypeToggle() {
  return `<button type="button" class="ghost day-off-type-toggle" id="toggle-day-off-type" aria-pressed="${!ui.hideDayOffTypes}">${ui.hideDayOffTypes ? icons.eyeOff : icons.eye}<span>Day Off Type</span></button>`;
}

function renderRotations() {
  restoreRotationDrafts();
  const department = byId(state.departments, ui.selectedDepartmentId);
  return `
    ${renderTopbar("Rotations", "Weekly rotation templates by department. Each column maps to a real weekday.", `<div class="top-actions">${renderDayOffTypeToggle()}<select id="department-select">${departmentOptions(ui.selectedDepartmentId)}</select></div>`)}
    <div class="rotation-workspace">${renderRotationWorkspace(department)}</div>
  `;
}

function rotationDraftKey() { return `sport360-rotation-drafts:${state.currentUserId}`; }
function restoreRotationDrafts() {
  if (ui.rotationDraftsOwner === state.currentUserId) return;
  ui.rotationDraftsOwner = state.currentUserId;
  try {
    const saved = JSON.parse(sessionStorage.getItem(rotationDraftKey()) || "null");
    ui.rotationDrafts = Array.isArray(saved?.changes) ? saved.changes : [];
    if (saved?.date) ui.rotationLeadEffectiveStart = saved.date;
    ui.rotationEffectiveEnd=saved?.end||null;
  } catch { ui.rotationDrafts = []; }
}
function persistRotationDrafts() {
  sessionStorage.setItem(rotationDraftKey(), JSON.stringify({ changes: ui.rotationDrafts, date: ui.rotationLeadEffectiveStart,end:ui.rotationEffectiveEnd }));
}
function departmentRotationDrafts() {
  if (isRolePreviewActive()) return [];
  return ui.rotationDrafts.filter(item => item.departmentId === ui.selectedDepartmentId);
}
function personRotationDraft(profileId) {
  return departmentRotationDrafts().find(item => item.profileId === profileId);
}
function previewRotations() {
  return applyRotationDrafts(state, ui.selectedDepartmentId, departmentRotationDrafts(), ui.rotationLeadEffectiveStart);
}
function rotationTeams(profile) {return rotationLeadTeamIds(state,profile?.id,ui.selectedDepartmentId);}
function rotationEditTeam(profile,preferred) {
  const teams=rotationTeams(profile);
  return teams.includes(preferred)?preferred:teams.find(id=>weeklyLeadPattern(state.departmentLeadRotations,id,ui.rotationLeadEffectiveStart).includes(profile?.id))
    ||(teams.includes(profile?.scheduleGroupDepartmentId)?profile.scheduleGroupDepartmentId:teams[0]);
}
function canEditRotationProfile(profile) {
  return canManageProfileDepartment(profile)&&!isRolePreviewActive()&&(!isDepartmentContainer(state,ui.selectedDepartmentId)||state.rotationTeamScopesEnabled);
}
function rotationProfileLeadDays(profile,date,rotations=state.departmentLeadRotations) {
  return Array.from({length:7},(_,day)=>rotationTeams(profile).some(id=>weeklyLeadPattern(rotations,id,date)[day]===profile.id));
}
function displayedRotation(profileId) {
  const draft = personRotationDraft(profileId);
  if (draft?.action === "reset") return null;
  if (draft) return { id: draft.sourceVersionId || "", profileId,
    effectiveStart: draft.applyPrimary===false?(latestRotationForProfile(profileId)?.effectiveStart||ui.rotationLeadEffectiveStart):draft.effectiveStart || ui.rotationLeadEffectiveStart, effectiveEnd:draft.effectiveEnd||ui.rotationEffectiveEnd,pattern: draft.pattern };
  return activeRotationLogic([],profileId,ui.rotationLeadEffectiveStart,state.rotationRanges)||latestRotationForProfile(profileId);
}
function rotationPreviewDate(profileId, rotation) {
  const draft = personRotationDraft(profileId);
  if (draft) return draft.effectiveStart || ui.rotationLeadEffectiveStart;
  return rotation?.effectiveStart > ui.rotationLeadEffectiveStart ? rotation.effectiveStart : ui.rotationLeadEffectiveStart;
}

function rotationRangeDrawer() {
  const profiles=departmentProfiles().filter(p=>displayedRotation(p.id)&&canEditRotationProfile(p)&&(!ui.drawer.onlyProfileId||p.id===ui.drawer.onlyProfileId));
  if(!state.rotationRangesEnabled||isRolePreviewActive())return '<p class="hint">Rotation ranges are unavailable.</p>';
  if(!state.rotationCopyTeamsEnabled)return '<p class="hint">Apply migration 050 to enable automatic copies of each team\'s weekly Lead assignments.</p>';
  const start=ui.drawer.rangeStart||`${ui.rotationLeadEffectiveStart.slice(0,7)}-01`;
  const end=ui.drawer.rangeEnd||addDays(`${addMonths(start.slice(0,7),1)}-01`,-1);
  return `<form id="rotation-range-form" class="drawer-form"><p class="hint">Copy the patterns currently displayed, including pending edits and weekly Lead choices. This also works without any edits. Only the selected dates are affected; ongoing versions and daily exceptions stay intact.</p>
    <div class="form-grid two"><label>From<input name="startDate" type="date" required value="${start}" ${isAdmin()?"":`min="${todayIso}"`}></label><label>Through<input name="endDate" type="date" required min="${start}" value="${end}"></label></div>
    <fieldset class="rotation-range-people"><legend>People</legend>${profiles.map(p=>`<label class="checkbox-row"><input type="checkbox" name="rangeProfileId" value="${p.id}" checked>${profileName(p)}</label>`).join("")||'<p class="hint">No editable patterns are available.</p>'}</fieldset>
    <p class="hint">Each team's weekly Lead assignments are copied automatically as shown. You do not need to choose a team.</p>
    <button class="primary wide" ${profiles.length?"":"disabled"}>Stage range</button><p class="hint">Review the marked people, then use Save Changes. Newer saved ranges take precedence inside overlapping dates.</p></form>`;
}

function rotationRangeRemoveDrawer() {
  const range=byId(state.rotationRanges,ui.drawer.rangeId);
  if(!range)return '<p class="hint">This saved range is unavailable.</p>';
  return `<div class="drawer-stack"><strong>${profileName(byId(state.profiles,range.profileId))}</strong><p>${range.effectiveStart} to ${range.effectiveEnd}</p><p class="hint">Remove this temporary application and reveal the saved rotation underneath. Daily exceptions and dates outside this range remain intact.</p><button class="danger wide" id="confirm-remove-rotation-range" ${isMutationPending()?"disabled":""}>Remove range</button></div>`;
}

function bindRotationRangeEvents() {
  const form=document.querySelector('#rotation-range-form');
  if(form){
    bindDateRange(form,'startDate','endDate');
    form.addEventListener('submit',event=>{
      event.preventDefault();if(isRolePreviewActive()||!canManageDepartment(ui.selectedDepartmentId)||!state.rotationCopyTeamsEnabled)return;
      const values=new FormData(form),start=values.get('startDate'),end=values.get('endDate'),ids=values.getAll('rangeProfileId');
      if(!ids.length){notify('Choose at least one person.','error');return;}
      if(!start||!end||end<start||!editableDate(start)){notify('Choose an allowed start and end date.','error');return;}
      const before=structuredClone(ui.rotationDrafts);
      for(const id of ids){
        const person=byId(state.profiles,id),rotation=displayedRotation(id),old=personRotationDraft(id);
        if(!person||!rotation||!canManageProfileDepartment(person))return;
        const leadDepartmentId=rotationEditTeam(person,old?.leadDepartmentId);
        const alsoLeadDaysByDepartment=Object.fromEntries(rotationTeams(person).map(team=>[team,weeklyLeadPattern(ui.rotationPreview?.departmentLeadRotations||state.departmentLeadRotations,team,rotationPreviewDate(id,rotation)).map((p,day)=>p===id&&byId(state.statuses,rotation.pattern[day])?.kind==='working')]));
        const leadDays=weeklyLeadPattern(ui.rotationPreview?.departmentLeadRotations||state.departmentLeadRotations,leadDepartmentId,rotationPreviewDate(id,rotation)).map((p,day)=>p===id&&byId(state.statuses,rotation.pattern[day])?.kind==='working');
        const draft=old?{...old}:{profileId:id,departmentId:ui.selectedDepartmentId,leadDepartmentId,pattern:[...rotation.pattern],leadDays,action:'save',applyPrimary:false,effectiveStart:null};
        draft.alsoRange={start,end};draft.alsoLeadDaysByDepartment=alsoLeadDaysByDepartment;ui.rotationDrafts=ui.rotationDrafts.filter(r=>r.departmentId!==ui.selectedDepartmentId||r.profileId!==id);ui.rotationDrafts.push(draft);
      }
      try{previewRotations();}catch(error){ui.rotationDrafts=before;notify(error.message,'error');return;}
      persistRotationDrafts();ui.drawer=null;render();
    });
  }
  document.querySelector('#also-person-rotation-range')?.addEventListener('click',()=>{ui.drawer={type:'rotation-range',onlyProfileId:ui.drawer.profileId};render();});
  document.querySelector('#rotation-form input[name="effectiveEnd"]')?.addEventListener('change',event=>{
    const start=document.querySelector('#rotation-form input[name="effectiveStart"]').value;
    if(ui.drawer.sourceRangeId&&!event.target.value){event.target.value=byId(state.rotationRanges,ui.drawer.sourceRangeId).effectiveEnd;notify('A saved range needs an end date. Use Remove to reveal the ongoing rotation.','error');return;}
    if(event.target.value&&event.target.value<start)event.target.value=start;
    ui.drawer.endOverride=true;ui.drawer.effectiveEnd=event.target.value||null;ui.drawer.applyPrimary=true;stageRotationDrawer();
  });
  document.querySelectorAll('[data-edit-rotation-range]').forEach(button=>button.addEventListener('click',()=>{
    const range=byId(state.rotationRanges,button.dataset.editRotationRange);
    if(!range||!rotationTeams(byId(state.profiles,range.profileId)).includes(range.departmentId)||!canEditRotationProfile(byId(state.profiles,range.profileId))||!editableDate(range.effectiveStart))return;
    ui.drawer={type:'rotation-detail',profileId:range.profileId,leadDepartmentId:range.departmentId,sourceRangeId:range.id,effectiveStart:range.effectiveStart,effectiveEnd:range.effectiveEnd,endOverride:true,patternDraft:[...range.pattern],preserveLeads:range.leadDays===null};render();
  }));
  document.querySelector('#rotation-lead-team')?.addEventListener('change',event=>{
    if(personRotationDraft(ui.drawer.profileId))return;
    ui.drawer={type:'rotation-detail',profileId:ui.drawer.profileId,rotationId:ui.drawer.rotationId,leadDepartmentId:event.target.value};render();
  });
  document.querySelector('#confirm-remove-rotation-range')?.addEventListener('click',async()=>{
    const range=byId(state.rotationRanges,ui.drawer.rangeId),profile=byId(state.profiles,range?.profileId);
    if(!range||!profile||!canManageDepartment(range.departmentId)||!editableDate(range.effectiveStart)||isRolePreviewActive())return;
    await runMutation('rotation-range-remove',{pending:'Removing rotation range...',success:'Rotation range removed. Saved rotations remain intact.',failure:'The range could not be removed.'},async()=>{
      if(dataStore.mode==='demo'){state.rotationRanges=state.rotationRanges.filter(r=>r.id!==range.id);audit('rotation.range_removed','profile',profile.id,`${range.effectiveStart} to ${range.effectiveEnd}`);}
      else state.rotationRanges=(await dataStore.removeRotationRange(range)).ranges;
      await saveState();ui.drawer=null;
    });
  });
}

function renderRotationWorkspace(department = byId(state.departments, ui.selectedDepartmentId)) {
  let previewError = "";
  try { ui.rotationPreview = previewRotations(); }
  catch (error) { ui.rotationPreview = state; previewError = error.message; }
  const profiles = departmentProfiles();
  const canEditDepartmentRotations = canManageDepartment(ui.selectedDepartmentId) && !isRolePreviewActive()&&(!isDepartmentContainer(state,ui.selectedDepartmentId)||state.rotationTeamScopesEnabled);
  const stats = rotationStats(profiles);
  const changes = departmentRotationDrafts();
  return `
    ${previewError ? `<p class="hint" role="alert">${escapeHtml(previewError)} Reopen Saved versions or discard the pending correction.</p>` : ""}
    ${isDepartmentContainer(state,ui.selectedDepartmentId)&&!state.rotationTeamScopesEnabled?'<p class="hint" role="status">Combined rotation editing requires migration 049. You can still edit each individual department.</p>':''}
    <section class="rotation-overview">
      <div class="rotation-overview-copy">
        <span class="eyebrow">${department?.name || "Department"} Rotation Health</span>
        <strong>${stats.ready}/${stats.total} people ready</strong>
        <p>${stats.missing ? `${stats.missing} ${stats.missing === 1 ? "person still needs" : "people still need"} a weekly pattern.` : "Every department member has a weekly pattern."}</p>
      </div>
      <div class="rotation-overview-stats">
        <span><strong>${stats.workingSlots}</strong> work slots</span>
        <span><strong>${stats.offSlots}</strong> off slots</span>
        <span><strong>${stats.morningSlots}</strong> morning</span>
        <span><strong>${stats.nightSlots}</strong> night</span>
        <span><strong>${stats.leadSlots}</strong> lead</span>
        <span><strong>${stats.nextEffective || "None"}</strong> next start</span>
      </div>
    </section>
    ${canEditDepartmentRotations ? `
      <section class="rotation-direct-toolbar">
        <label>Effective start<input type="date" id="rotation-edit-effective-start" value="${ui.rotationLeadEffectiveStart}" ${isAdmin() ? "" : `min="${todayIso}"`}></label>
        ${state.rotationRangesEnabled?`<label>Effective end <span class="hint">Optional</span><input type="date" id="rotation-edit-effective-end" min="${ui.rotationLeadEffectiveStart}" value="${ui.rotationEffectiveEnd||""}"></label><button class="ghost" data-open-drawer="rotation-range">${icons.copy} Also apply to range</button>`:""}
        <span class="rotation-save-status" role="status">${changes.length ? `${changes.length} ${changes.length === 1 ? "person" : "people"} changed · Not saved` : "No unsaved changes"}</span>
        <button class="primary" id="save-rotation-edit" ${changes.length ? "" : "disabled"}>${icons.copy} Save Changes${changes.length ? ` (${changes.length})` : ""}</button>
        <button class="ghost" id="discard-rotation-changes" ${changes.length ? "" : "disabled"}>Discard changes</button>
        <button class="ghost" id="paste-department-rotation" ${ui.rotationClipboard && profiles.length ? "" : "disabled"}>${icons.paste} Paste to department</button>
      </section>
    ` : ""}
    <section class="rotation-board ${ui.hideDayOffTypes ? "hide-day-off-types" : ""}">
      <div class="rotation-grid">
        <div class="rotation-head">
          <span>People</span>
          <strong>${department?.name || "Department"}</strong>
        </div>
        ${weekDays.map((day) => `<div class="rotation-day-head">${day}</div>`).join("")}
        ${renderDepartmentScheduleRows(department, profiles, renderRotationRow)}
      </div>
    </section>
  `;
}

function rotationStats(profiles) {
  const rotations = profiles.map((profile) => displayedRotation(profile.id)).filter(Boolean);
  const totals = rotations.flatMap(rotation => sanitizeRotationPattern(rotation.pattern).map((statusId, day) => ({ statusId,
    lead: rotationProfileLeadDays(byId(state.profiles,rotation.profileId),rotationPreviewDate(rotation.profileId,rotation),ui.rotationPreview?.departmentLeadRotations||state.departmentLeadRotations)[day] }))).reduce((acc, { statusId, lead }) => {
    const status = byId(state.statuses, statusId);
    if (status?.kind === "working") acc.workingSlots += 1;
    else acc.offSlots += 1;
    if (lead && status?.kind === "working") acc.leadSlots += 1;
    if (!lead && statusId === "morning") acc.morningSlots += 1;
    if (!lead && statusId === "night") acc.nightSlots += 1;
    return acc;
  }, { workingSlots: 0, offSlots: 0, morningSlots: 0, nightSlots: 0, leadSlots: 0 });
  const futureStarts = rotations
    .map((rotation) => rotation.effectiveStart)
    .filter((date) => date >= todayIso)
    .sort();
  return {
    total: profiles.length,
    ready: rotations.length,
    missing: Math.max(profiles.length - rotations.length, 0),
    nextEffective: futureStarts[0],
    ...totals
  };
}

function renderRotationRow(profile) {
  const rotation = displayedRotation(profile.id);
  const draft = personRotationDraft(profile.id);
  const pattern = rotation ? sanitizeRotationPattern(rotation.pattern) : Array.from({ length: 7 });
  const missingClass = rotation ? "" : " missing";
  const canEdit = canEditRotationProfile(profile);
  const personContent = `
    <div class="avatar">${avatar(profile)}</div>
    <div class="rotation-person-meta">
      <strong>${profileName(profile)}</strong>
      <span>${rotation ? `${!draft&&rotation.effectiveStart>ui.rotationLeadEffectiveStart?'Starts':'Effective'} ${rotation.effectiveStart}${rotation.effectiveEnd?` to ${rotation.effectiveEnd}`:""}${!draft&&rotation.effectiveStart>ui.rotationLeadEffectiveStart?' · Not active on page date':''}${draft?.alsoRange?` · Also ${draft.alsoRange.start} to ${draft.alsoRange.end}`:draft?.effectiveStart ? " · Personal date" : ""}` : "Missing weekly pattern"}</span>
      ${draft ? `<span class="rotation-dirty-marker" title="Unsaved rotation changes">${icons.activity} ${draft.action === "reset" ? "Reset pending" : draft.action === "move" ? "Date correction pending" : "Edited"}</span>` : ""}
    </div>
    ${rotation ? "" : `<mark>Setup</mark>`}
  `;
  return `
    <div class="employee-cell rotation-person rotation-person-direct${missingClass}${draft ? " is-dirty" : ""}" data-rotation-person="${profile.id}">
      <button class="rotation-person-open" data-open-drawer="${canEdit ? "rotation-detail" : "person"}" data-profile-id="${profile.id}" data-rotation-id="${rotation?.id || ""}" aria-label="${canEdit ? "Edit rotation for" : "View"} ${escapeHtml(profile.name)}">
        ${personContent}
      </button>
      ${canEdit ? `<div class="rotation-copy-actions">
        <button class="ghost icon-button" data-copy-rotation="${profile.id}" aria-label="Copy rotation from ${escapeHtml(profile.name)}" title="Copy rotation" ${rotation ? "" : "disabled"}>${icons.copy}</button>
        <button class="ghost icon-button" data-paste-rotation="${profile.id}" aria-label="Paste rotation to ${escapeHtml(profile.name)}" title="Paste rotation" ${ui.rotationClipboard ? "" : "disabled"}>${icons.paste}</button>
      </div>` : ""}
    </div>
    ${pattern.map((statusId, index) => renderRotationCell(profile, rotation, statusId, index)).join("")}
  `;
}

function renderHierarchy() {
  const levels = [
    ["manager", "Manager"],
    ["lead", "Lead"],
    ["artist", "Artist"]
  ];
  const selectedDepartments = selectedHierarchyDepartments();
  const departments = visibleDepartments();
  const unassignedProfiles = isAdmin() ? state.profiles.filter((profile) => !profileDepartmentIds(profile).length) : [];
  const departmentSections = [
    ...selectedDepartments.map((department) => {
      const profiles = hierarchyProfilesForDepartment(department.id);
      return {
        id: department.id,
        name: department.name,
        meta: `${profiles.length} ${profiles.length === 1 ? "person" : "people"}`,
        profiles
      };
    }),
    ...(unassignedProfiles.length && selectedDepartments.length === departments.length ? [{
      id: "unassigned",
      name: "Unassigned",
      meta: `${unassignedProfiles.length} ${unassignedProfiles.length === 1 ? "person" : "people"}`,
      profiles: unassignedProfiles
    }] : [])
  ];
  const action = `
    <div class="top-actions compact-actions hierarchy-filters">
      <button class="segment" data-hierarchy-select="all">All</button>
      <button class="segment" data-hierarchy-select="none">Clear</button>
      ${departments.map((department) => `
        <button class="segment ${ui.hierarchyDepartmentIds.includes(department.id) ? "active" : ""}" data-hierarchy-department-filter="${department.id}">
          ${departmentLabel(department)}
        </button>
      `).join("")}
    </div>
  `;
  return `
    ${renderTopbar("Hierarchy", "Pick one or more departments and view people as Managers, Leads, and Artists inside each.", action)}
    <section class="hierarchy-board">
      ${departmentSections.length ? departmentSections.map((section) => renderHierarchyDepartment(section, levels)).join("") : `<div class="empty-state"><strong>No departments selected</strong><span>Choose one or more departments above.</span></div>`}
    </section>
  `;
}

function renderHierarchyDepartment(section, levels) {
  const canDrop = section.profiles.some(canEditHierarchy) && !isRolePreviewActive();
  return `
    <section class="hierarchy-department" data-hierarchy-department="${section.id}">
      <div class="hierarchy-department-head">
        <span class="eyebrow">Department</span>
        <strong>${section.name}</strong>
        <small>${section.meta}</small>
      </div>
      <div class="hierarchy-levels">
        ${levels.map(([level, label], index) => {
          const profiles = section.profiles.filter((profile) => normalizeHierarchyLevel(profile.seniorityLevel) === level);
          return `
            <section class="hierarchy-level level-${level}" ${canDrop ? `data-hierarchy-drop-level="${level}"` : ""}>
              <div class="hierarchy-level-head">
                <span>${String(index + 1).padStart(2, "0")}</span>
                <div>
                  <strong>${label}</strong>
                  <small>${profiles.length} ${profiles.length === 1 ? "person" : "people"}</small>
                </div>
              </div>
              <div class="hierarchy-people">
                ${profiles.length ? profiles.map((profile) => renderHierarchyPerson(profile, section.id)).join("") : `<span class="hierarchy-empty">No people assigned</span>`}
              </div>
            </section>
          `;
        }).join("")}
      </div>
    </section>
  `;
}

function renderHierarchyPerson(profile, activeDepartmentId) {
  const editable = canEditHierarchy(profile) && !isRolePreviewActive();
  const departments = profileDepartmentNames(profile);
  const activeDepartmentName = byId(state.departments, activeDepartmentId)?.name;
  const otherDepartments = activeDepartmentName ? departments.filter((department) => department !== activeDepartmentName) : departments;
  return `
    <div class="hierarchy-person-card">
    <button class="hierarchy-person" data-open-drawer="person" data-profile-id="${profile.id}" draggable="${editable}" ${editable ? `data-hierarchy-drag="${profile.id}" title="Drag ${escapeHtml(profile.name)} to another hierarchy level"` : ""}>
      <div class="avatar">${avatar(profile)}</div>
      <div>
        <strong>${profileName(profile)}</strong>
        <span>${escapeHtml(teamJobTitle(profile))}</span>
      </div>
      <div class="hierarchy-departments">
        ${activeDepartmentName ? `<em>${activeDepartmentName}</em>` : ""}
        ${otherDepartments.length ? otherDepartments.map((department) => `<em>${department}</em>`).join("") : activeDepartmentName ? "" : `<em>Unassigned</em>`}
      </div>
    </button>
    ${editable ? `<div class="hierarchy-card-actions"><select data-hierarchy-level-picker="${profile.id}" aria-label="Hierarchy level for ${escapeHtml(profile.name)}">${seniorityLevels.map(([value, label]) => `<option value="${value}" ${normalizeHierarchyLevel(profile.seniorityLevel) === value ? "selected" : ""}>${label}</option>`).join("")}</select></div>` : ""}
    </div>
  `;
}

async function moveHierarchyPerson(profileId, level) {
  const profile = byId(state.profiles, profileId);
  if (!profile || !seniorityLevels.some(([value]) => value === level) || !canEditHierarchy(profile) || isRolePreviewActive()
    || isMutationPending() || normalizeHierarchyLevel(profile.seniorityLevel) === level) return;
  const keyboardMove = document.activeElement?.hasAttribute("data-hierarchy-level-picker");
  await runMutation("hierarchy-move", {
    pending: "Updating hierarchy...", success: `${profile.name} moved to ${hierarchyLevelLabel(level)}.`,
    failure: "The hierarchy change could not be saved."
  }, async () => {
    const saved=await dataStore.updateProfileHierarchy({ ...profile, seniorityLevel: level });
    profile.seniorityLevel = level;
    profile.title=saved?.title || derivedProfileTitle(state,profile);
    if (dataStore.mode === "demo") audit("profile.hierarchy_updated", "profile", profile.id, `${profile.name}: ${hierarchyLevelLabel(level)}`);
    await saveState();
  });
  document.querySelector(`[${keyboardMove ? "data-hierarchy-level-picker" : "data-hierarchy-drag"}="${CSS.escape(profileId)}"]`)?.focus();
}

function bindHierarchyEditing() {
  const clearDrag = () => {
    ui.hierarchyDragProfileId = null;
    ui.hierarchySuppressClickUntil = performance.now() + 200;
    document.querySelectorAll(".hierarchy-level.is-drop-target").forEach(row => row.classList.remove("is-drop-target"));
  };
  document.querySelectorAll("[data-hierarchy-drag]").forEach(card => {
    card.addEventListener("dragstart", event => {
      const profile = byId(state.profiles, card.dataset.hierarchyDrag);
      if (!canEditHierarchy(profile) || isRolePreviewActive() || isMutationPending()) { event.preventDefault(); return; }
      ui.hierarchyDragProfileId = profile.id;
      event.dataTransfer.setData("application/x-sport360-profile", profile.id);
      event.dataTransfer.setData("text/plain", profile.id);
      event.dataTransfer.effectAllowed = "move";
    });
    card.addEventListener("dragend", clearDrag);
  });
  document.querySelectorAll("[data-hierarchy-drop-level]").forEach(row => {
    row.addEventListener("dragover", event => {
      const profile = byId(state.profiles, ui.hierarchyDragProfileId);
      if (!profile || !canEditHierarchy(profile) || isRolePreviewActive() || isMutationPending()) return;
      event.preventDefault(); event.dataTransfer.dropEffect = "move";
      document.querySelectorAll(".hierarchy-level.is-drop-target").forEach(other => other.classList.toggle("is-drop-target", other === row));
      row.classList.add("is-drop-target");
    });
    row.addEventListener("dragleave", event => { if (!row.contains(event.relatedTarget)) row.classList.remove("is-drop-target"); });
    row.addEventListener("drop", event => {
      const profileId = ui.hierarchyDragProfileId;
      if (!profileId) return;
      event.preventDefault(); clearDrag();
      void moveHierarchyPerson(profileId, row.dataset.hierarchyDropLevel);
    });
  });
  document.querySelectorAll("[data-hierarchy-level-picker]").forEach(picker => picker.addEventListener("change", () => {
    void moveHierarchyPerson(picker.dataset.hierarchyLevelPicker, picker.value);
  }));
}

function renderLeadRotationPanel(department) {
  if (!department) return "";
  const candidates = leadCandidates(department.id);
  const rotation = latestLeadRotation(department.id);
  const pattern = Array.from({ length: 7 }, (_, index) => rotation?.pattern?.[index] || "");
  const canEdit = false;
  return `
    <form class="lead-rotation-panel" id="lead-rotation-form">
      <div class="lead-rotation-head">
        <div>
          <span class="eyebrow">Department Lead Rotation</span>
          <strong>${rotation ? `Effective ${formatDay(rotation.effectiveStart)} ${formatDate(rotation.effectiveStart)}` : "No weekly lead rotation"}</strong>
          <p>Choose the default lead for each weekday. Scheduler day assignments override this pattern.</p>
        </div>
        <label>Effective start<input type="date" name="effectiveStart" value="${rotation?.effectiveStart || todayIso}" ${canEdit ? "" : "disabled"} required></label>
      </div>
      ${candidates.length ? `
        <div class="lead-rotation-days">
          ${weekDays.map((day, index) => `
            <label>
              <span>${day}</span>
              <select name="lead-${index}" ${canEdit ? "" : "disabled"}>
                <option value="">No lead</option>
                ${candidates.map((profile) => `<option value="${profile.id}" ${pattern[index] === profile.id ? "selected" : ""}>${profile.name}</option>`).join("")}
              </select>
            </label>
          `).join("")}
        </div>
        ${canEdit ? `<button class="primary">Save Lead Rotation</button>` : `<p class="hint">Use Edit Rotation to change weekly leads.</p>`}
      ` : `
        <div class="empty-state compact">
          <strong>No department members</strong>
          <span>Add people to this department before setting a lead rotation.</span>
        </div>
      `}
    </form>
  `;
}

function renderRotationCell(profile, rotation, statusId, weekday = 0) {
  const date = rotationPreviewDate(profile.id, rotation);
  const isLeadSlot = rotationProfileLeadDays(profile,date,ui.rotationPreview?.departmentLeadRotations||state.departmentLeadRotations)[weekday];
  if (!rotation) {
    return `
      <div class="rotation-cell shift-cell state-off missing" data-profile-id="${profile.id}" data-rotation-id="" data-weekday="${weekday}">
        ${canEditRotationProfile(profile) ? `<button type="button" class="rotation-cell-open" data-open-drawer="rotation-detail" data-profile-id="${profile.id}" data-weekday="${weekday}" aria-label="Set ${escapeHtml(profile.name)} ${weekDays[weekday]} rotation shift"></button>` : ""}
        <span class="shift-icon">${icons.scheduler}</span>
        <span class="shift-label">No template</span>
        <small>Template</small>
      </div>
    `;
  }
  const status = byId(state.statuses, statusId) || byId(state.statuses, "weekend");
  const showsLeadShift = isLeadSlot && isScheduleLeadAvailable(status);
  const canAssignLead = canEditRotationProfile(profile)
    && !isRolePreviewActive()
    && isScheduleLeadAvailable(status)
    && !showsLeadShift;
  const availabilityState = status.id === "ground" ? "state-away" : status.kind === "working" ? "state-working" : "state-off";
  const visualId = showsLeadShift ? "lead" : status.id;
  const icon = showsLeadShift ? icons.lead : statusIcons[status.id] || icons.scheduler;
  const label = showsLeadShift ? "Lead" : displayStatusLabel(status) || "Unassigned";
  const leadLabel = `Make ${profile.name} the ${weekDays[weekday]} lead`;
  return `
    <div class="rotation-cell shift-cell ${availabilityState} ${visualId} ${showsLeadShift ? "is-lead-shift" : ""} ${canAssignLead ? "can-assign-lead" : ""}" data-profile-id="${profile.id}" data-rotation-id="${rotation?.id || ""}" data-weekday="${weekday}" aria-label="${profile.name}, ${weekDays[weekday]}, ${label}">
      ${canEditRotationProfile(profile) ? `<button type="button" class="rotation-cell-open" data-open-drawer="rotation-detail" data-profile-id="${profile.id}" data-rotation-id="${rotation?.id || ""}" data-weekday="${weekday}" aria-label="Edit ${escapeHtml(profile.name)} ${weekDays[weekday]} rotation shift"></button>` : ""}
      <span class="shift-icon">${icon}</span>
      <span class="shift-label">${label}</span>
      <small>${showsLeadShift ? "Weekly lead" : "Template"}</small>
      ${canAssignLead
        ? `<button type="button" class="lead-shift-button" data-assign-rotation-lead="${profile.id}" data-weekday="${weekday}" aria-label="${leadLabel}" aria-pressed="false" title="${leadLabel}">${icons.lead}</button>`
        : ""}
    </div>
  `;
}

function latestRotationForProfile(profileId) {
  return state.rotationVersions
    .filter((rotation) => rotation.profileId === profileId)
    .sort((a, b) => b.effectiveStart.localeCompare(a.effectiveStart))[0];
}

function managerPreviewOptions() {
  if (dataStore.mode === "supabase") return state.managerPreviewProfiles || [];
  const actor = byId(state.profiles, currentUser()?.profileId);
  const ownTeams = new Set(profileTeamIds(state, actor));
  return state.profiles.filter((profile) => profile.userId && roleForProfile(profile) === "employee")
    .map((profile) => ({
      profileId: profile.id,
      departmentIds: profileTeamIds(state, profile).filter((id) => ownTeams.has(id))
    })).filter((item) => item.departmentIds.length);
}

function adminPreviewProfiles(role, departmentId) {
  return state.profiles.filter((profile) => profile.userId && roleForProfile(profile) === role
    && profileTeamIds(state, profile).includes(departmentId));
}

function renderSettings() {
  if (isRolePreviewActive() || !canStartRolePreview()) return renderScheduler();
  const admin = isAdmin();
  const activeTab = admin ? ui.settingsTab === "special"&&!state.specialLeave.enabled ? "schedule" : ui.settingsTab : "preview";
  const tab = (key, label) => `<button type="button" role="tab" id="settings-${key}-tab" data-settings-tab="${key}"
    aria-selected="${activeTab === key}" aria-controls="settings-${key}-panel" tabindex="${activeTab === key ? 0 : -1}">${label}</button>`;
  return `
    ${renderTopbar("Settings", admin ? "Manage shift labels and preview access." : "Preview your employees’ workspace.")}
    <div class="team-tabs settings-tabs" role="tablist" aria-label="Settings">
      ${admin ? tab("schedule", "Schedule") : ""}${admin&&state.specialLeave.enabled?tab("special","Special Leave"):""}${tab("preview", "Role Preview")}
    </div>
    ${activeTab === "preview" ? renderRolePreviewSettings(admin) : activeTab === "special" && admin ? renderSpecialSettings(state.specialLeave,isMutationPending(),ui.specialTypeDraft) : `
      <div class="settings-panels" id="settings-schedule-panel" role="tabpanel" aria-labelledby="settings-schedule-tab">
        ${renderStaffingSettings(state,staffingDepartments(),ui.staffingDepartmentId,isMutationPending(),ui.staffingDraft)}
        ${timeOffUI?.enabled()?timeOffUI.settings():""}
        ${state.holidayEntitlementsEnabled ? `<section class="list-panel calendar-workflow-panel" aria-labelledby="low-day-settings-title">
          <h2 id="low-day-settings-title">Low Days</h2>
          <form id="low-day-expiry-form" class="low-day-expiry-form">
            <label>Expiry in calendar days<input type="number" name="days" min="1" max="365" required
              value="${ui.lowDayExpiryDraft ?? state.lowDayExpiryDays}"></label>
            <button type="submit" class="primary" ${isMutationPending() ? "disabled" : ""}>Save expiry</button>
          </form>
          <p class="hint">Applies to new worked-day credits and newly reviewed holidays. Existing deadlines stay as saved.</p>
        </section>` : ""}
        <section class="list-panel calendar-workflow-panel settings-status-panel" aria-labelledby="settings-shift-labels">
          <div class="team-section-head"><h2 id="settings-shift-labels">Shift Labels</h2>
            <button class="primary" data-open-drawer="status">${icons.plus} New Status</button>
          </div>
          <div class="status-grid">
            ${state.statuses.filter((status) => status.id !== "low_day"&&!isSpecialLeave(status.id)).map((status) => `
              <button class="status-card ${status.id === "vacation" ? "annual-status-card" : ""}" data-open-drawer="status-detail" data-status-id="${status.id}">
                <span class="shift-icon">${statusIcons[status.id] || icons.scheduler}</span>
                <strong>${escapeHtml(displayStatusLabel(status))}</strong>
                <em>${escapeHtml(status.kind)}</em>
              </button>
            `).join("")}
          </div>
        </section>
      </div>
    `}
  `;
}

function renderRolePreviewSettings(admin) {
  const teams = assignableDepartments(state);
  const selectedTeam = teams.find((team) => team.id === ui.rolePreviewDraftDepartmentId) || teams[0];
  const role = ui.rolePreviewDraftRole;
  const profiles = admin ? adminPreviewProfiles(role, selectedTeam?.id)
    : managerPreviewOptions().map((item) => byId(state.profiles, item.profileId)).filter(Boolean);
  profiles.sort((first, second) => first.name.localeCompare(second.name));
  return `<section class="list-panel role-preview-panel" id="settings-preview-panel" role="tabpanel" aria-labelledby="settings-preview-tab">
    <div class="role-preview-panel-copy">
      <h2>Preview as a role</h2>
      <p class="hint">${admin ? "Choose a role, team, and person with that access." : "Choose an employee from your teams."} Preview is read-only.</p>
    </div>
    <form id="role-preview-form" class="role-preview-form ${admin ? "" : "manager-preview-form"}">
      ${admin ? `
        <label>Role<select name="role" id="role-preview-role">
          <option value="lead" ${role === "lead" ? "selected" : ""}>Lead</option>
          <option value="employee" ${role === "employee" ? "selected" : ""}>Employee</option>
        </select></label>
        <label>Department<select name="departmentId" id="role-preview-department" ${teams.length ? "" : "disabled"}>
          ${teams.map((team) => `<option value="${team.id}" ${team.id === selectedTeam?.id ? "selected" : ""}>${escapeHtml(team.name)}</option>`).join("")}
        </select></label>
      ` : ""}
      <label>${admin ? "Representative profile" : "Person"}<select name="profileId" id="role-preview-profile" required ${profiles.length ? "" : "disabled"}>
        <option value="">${profiles.length ? "Choose person" : "No matching people"}</option>
        ${profiles.map((profile) => `<option value="${profile.id}">${escapeHtml(profile.name)}</option>`).join("")}
      </select></label>
      <button type="submit" class="primary" ${profiles.length ? "" : "disabled"}>Start Preview</button>
    </form>
  </section>`;
}

async function startRolePreview(event) {
  event.preventDefault();
  if (!canStartRolePreview() || isRolePreviewActive() || isMutationPending()) return;
  const form = new FormData(event.currentTarget);
  const profileId = form.get("profileId");
  const admin = isAdmin();
  const role = admin ? form.get("role") : "employee";
  let departmentIds;
  if (admin) {
    const departmentId = form.get("departmentId");
    if (!["lead", "employee"].includes(role)
      || !adminPreviewProfiles(role, departmentId).some((profile) => profile.id === profileId)) {
      notify("Choose a person who matches the selected role and department.", "error");
      return;
    }
    departmentIds = [departmentId];
  } else {
    if (dataStore.mode === "supabase") {
      const actorId = state.currentUserId;
      try {
        const fresh = await dataStore.loadSchedulerTools();
        if (state.currentUserId !== actorId || ui.activeView !== "settings" || isRolePreviewActive()) return;
        Object.assign(state, fresh);
      } catch (error) {
        notify(error.message || "Unable to check preview access.", "error");
        return;
      }
    }
    departmentIds = managerPreviewOptions().find((item) => item.profileId === profileId)?.departmentIds;
    if (!departmentIds?.length) {
      notify("Choose an employee from your own teams.", "error");
      return;
    }
  }
  const departmentId = departmentIds.includes(ui.selectedDepartmentId) ? ui.selectedDepartmentId : departmentIds[0];
  ui.rolePreview = { active: true, role, departmentId, departmentIds, profileId, returnDepartmentId: ui.selectedDepartmentId };
  ui.rotationClipboard = null;
  ui.rotationLeadDraftPattern = null;
  ui.rolePreviewDraftRole = role;
  ui.rolePreviewDraftDepartmentId = departmentId;
  ui.activeView = "scheduler";
  ui.selectedDepartmentId = departmentId;
  ui.peopleDepartmentId = "all";
  ui.departmentFocusId = departmentId;
  ui.hierarchyDepartmentIds = departmentIds;
  ui.schedulerEditMode = false;
  ui.schedulerLeadDrafts = [];
  ui.drawer = null;
  ui.notice = "";
  render();
}

function exitRolePreview() {
  if (!isRolePreviewActive()) return;
  const previousDepartmentId = ui.rolePreview.returnDepartmentId;
  ui.rolePreview = null;
  ui.rotationClipboard = null;
  ui.rotationLeadDraftPattern = null;
  const teams = visibleDepartments();
  const firstDepartment = teams.find((department) => department.id === previousDepartmentId) || teams[0];
  ui.activeView = "scheduler";
  ui.selectedDepartmentId = firstDepartment?.id || "";
  ui.peopleDepartmentId = "all";
  ui.departmentFocusId = firstDepartment?.id || "";
  ui.hierarchyDepartmentIds = teams.map((department) => department.id);
  ui.schedulerEditMode = false;
  ui.schedulerLeadDrafts = [];
  ui.drawer = null;
  notify("Role Preview closed.", "success");
}

function renderActivity() {
  const entries = filteredActivityEntries();
  const allEntries = [...state.auditLog].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const counts = activityCounts(allEntries);
  return `
    ${renderTopbar("Activity", "Recent schedule, profile, annual, department, rotation, and settings changes.", `
      <div class="top-actions">
        <input id="activity-search" class="activity-search" placeholder="Search activity" value="${ui.activitySearch}">
      </div>
    `)}
    <section class="activity-summary">
      <span><strong>${allEntries.length}</strong> total</span>
      <span><strong>${counts.schedule}</strong> schedule</span>
      <span><strong>${counts.vacation}</strong> annual</span>
      <span><strong>${counts.profile}</strong> profile</span>
      <span><strong>${counts.rotation}</strong> rotation</span>
    </section>
    <section class="control-row activity-filters">
      ${activityFilterButton("all", "All", allEntries.length)}
      ${activityFilterButton("schedule", "Schedule", counts.schedule)}
      ${activityFilterButton("vacation", "Annual", counts.vacation)}
      ${activityFilterButton("profile", "Profile", counts.profile)}
      ${activityFilterButton("department", "Department", counts.department)}
      ${activityFilterButton("rotation", "Rotation", counts.rotation)}
      ${activityFilterButton("system", "System", counts.system)}
    </section>
    <section class="activity-list">
      ${entries.length ? entries.map(renderActivityItem).join("") : `<div class="empty-state"><strong>No activity yet</strong><span>Changes will appear here as admins and leads work.</span></div>`}
    </section>
  `;
}

function renderActivityItem(entry) {
  const target = activityTarget(entry);
  const type = activityType(entry);
  const actionClass = activityActionClass(entry);
  const tag = target ? "button" : "article";
  const attrs = target ? `type="button" data-activity-target="${target.type}" data-activity-id="${target.id}"` : "";
  return `
    <${tag} class="activity-item ${target ? "clickable" : ""} type-${type} action-${actionClass}" ${attrs}>
      <div class="activity-type-mark">
        <span class="activity-dot"></span>
      </div>
      <div class="activity-copy">
        <div class="activity-line">
          <strong>${activityVerb(entry)}</strong>
          <em>${activityTypeLabel(entry)}</em>
        </div>
        <span>${escapeHtml(activityDetail(entry))}</span>
      </div>
      <time>${formatDateTime(entry.createdAt)}</time>
    </${tag}>
  `;
}

function filteredActivityEntries() {
  const query = ui.activitySearch.trim().toLowerCase();
  return [...state.auditLog]
    .filter((entry) => ui.activityType === "all" || activityType(entry) === ui.activityType)
    .filter((entry) => {
      if (!query) return true;
      return [entry.action, entry.entityType, entry.detail, activityDetail(entry), activityTypeLabel(entry)]
        .filter(Boolean)
        .some((value) => String(value).toLowerCase().includes(query));
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

function activityCounts(entries) {
  return entries.reduce((counts, entry) => {
    const type = activityType(entry);
    counts[type] = (counts[type] || 0) + 1;
    return counts;
  }, { schedule: 0, vacation: 0, profile: 0, department: 0, rotation: 0, system: 0 });
}

function activityFilterButton(id, label, count) {
  return `<button class="segment ${ui.activityType === id ? "active" : ""}" data-activity-filter="${id}">${label}<span>${count}</span></button>`;
}

function activityType(entry) {
  if (entry.action?.startsWith("schedule.") || entry.entityType === "schedule_override" || entry.entityType === "department_lead") return "schedule";
  if (entry.action?.startsWith("vacation.") || entry.action?.startsWith("annual.") || entry.entityType === "vacation_request") return "vacation";
  if (entry.action?.startsWith("profile.") || entry.action?.startsWith("role.") || entry.entityType === "profile" || entry.entityType === "user_role") return "profile";
  if (entry.action?.startsWith("department.") || entry.entityType === "department") return "department";
  if (entry.action?.startsWith("rotation.") || entry.entityType === "rotation_version") return "rotation";
  return "system";
}

function activityTypeLabel(entry) {
  const type = activityType(entry);
  if (type === "vacation") return "Annual";
  return type.charAt(0).toUpperCase() + type.slice(1);
}

function activityVerb(entry) {
  const [scope, action = "updated"] = entry.action.split(".");
  const normalized = action.replace(/_/g, " ");
  if(scope==="special_leave")return `Special Leave ${normalized}`;
  if (scope === "annual" && action === "year_renewed") return "Annual renewed";
  if (scope === "annual" && action === "balance_adjusted") return "Annual balance adjusted";
  if (scope === "schedule" && action === "override") return "Schedule changed";
  if (scope === "schedule" && action === "override_cleared") return "Schedule cleared";
  if (scope === "vacation" && action === "requested") return "Annual requested";
  if (scope === "vacation" && action === "approved") return "Annual approved";
  if (scope === "vacation" && action === "rejected") return "Annual rejected";
  if (scope === "profile" && action === "department_assigned") return "Member assigned";
  if (scope === "profile" && action === "department_removed") return "Member unassigned";
  if (scope === "profile" && action === "updated") return "Profile updated";
  if (scope === "profile" && action === "created") return "Profile created";
  if (scope === "rotation" && action === "saved") return "Rotation saved";
  if (scope === "department" && action === "lead_set") return "Day lead set";
  return `${scope.charAt(0).toUpperCase() + scope.slice(1)} ${normalized}`;
}

function activityActionClass(entry) {
  return entry.action.replace(/\./g, "-").replace(/_/g, "-");
}

function activityDetail(entry) {
  const target = activityTarget(entry);
  if (target?.label) return `${target.label} - ${entry.detail || entry.entityType}`;
  return entry.detail || entry.entityType;
}

function activityTarget(entry) {
  if (entry.entityType === "profile") {
    const profile = byId(state.profiles, entry.entityId);
    if (profile) return { type: "person", id: profile.id, label: profile.name };
  }
  if (entry.entityType === "department") {
    const department = byId(state.departments, entry.entityId);
    if (department) return { type: "department-detail", id: department.id, label: department.name };
  }
  if (entry.entityType === "vacation_request") {
    const request = byId(state.vacationRequests, entry.entityId);
    const profile = byId(state.profiles, request?.profileId);
    if (request) return { type: "request-detail", id: request.id, label: profile?.name };
  }
  if (entry.entityType === "rotation_version") {
    const rotation = byId(state.rotationVersions, entry.entityId);
    const profile = byId(state.profiles, rotation?.profileId);
    if (rotation) return { type: "rotation-detail", id: rotation.id, label: profile?.name };
  }
  return null;
}

function formatAction(action) {
  return action.split(".").map((part) => part.charAt(0).toUpperCase() + part.slice(1).replace(/_/g, " ")).join(" · ");
}

function formatDateTime(iso) {
  return new Date(iso).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  });
}

function relatedAuditEntries(predicate, limit = 4) {
  return state.auditLog
    .filter(predicate)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}

function renderMiniActivity(entries) {
  return `
    <div class="mini-activity">
      <span class="eyebrow">Recent Activity</span>
      ${entries.length ? entries.map((entry) => `
        <div class="mini-activity-item">
          <strong>${formatAction(entry.action)}</strong>
          <span>${escapeHtml(entry.detail)}</span>
          <time>${formatDateTime(entry.createdAt)}</time>
        </div>
      `).join("") : `<p class="hint">No recent activity for this item.</p>`}
    </div>
  `;
}

function renderDrawer() {
  if (!ui.drawer) return "";
  if(ui.drawer.type==="time-off")return timeOffUI.renderDrawer();
  const isCreation = isCreationDrawer();
  const isProfile = ui.drawer.type === "profile";
  const isCentered = isProfile || isCreation || ["request-detail", "rotation-paste", "rotation-delete", "rotation-future","rotation-range","rotation-range-remove"].includes(ui.drawer.type);
  const titleMap = {
    shift: "Shift Override",
    person: "Employee Profile",
    onboarding: "Review New Account",
    profile: ui.drawer.profileId ? "Edit Profile" : "New Profile",
    request: "New Annual",
    "request-detail": "Annual Request",
    "special-request": "New Special Leave",
    "special-detail": "Special Leave Request",
    lead: "Lead Assignment",
    "calendar-day": "Day Details",
    "low-day-work": "Override Day Off",
    events: "Schedule Events",
    event: ui.drawer.eventId ? "Edit Event" : "New Event",
    "event-remove": "Remove Event",
    "low-day-book": "Replacement Day",
    "holiday": ui.drawer.holidayId ? "Edit Public Holiday" : "Add Public Holiday",
    "holiday-remove": "Remove Public Holiday",
    holidays: "Public Holidays",
    "holiday-selection": "Save Public Holiday",
    "holiday-selection-remove": "Remove Public Holiday",
    "clear-worked-day": "Clear Worked Shift",
    coverage: "Coverage",
    department: "New Department",
    "department-detail": "Department",
    "department-member": "Add Member",
    rotation: "New Rotation",
    "rotation-detail": "Weekly Rotation",
    "rotation-paste": "Paste Department Rotation",
    "rotation-delete": "Delete Rotation",
    "rotation-range": "Also Apply to Range",
    "rotation-range-remove": "Remove Rotation Range",
    "rotation-future": "Review later versions",
    status: "New Status",
    "status-detail": "Status Label"
  };

  return `
    ${isProfile || ui.drawer.type === "lead" ? '<div class="profile-editor-scrim" aria-hidden="true"></div>' : ""}
    <aside class="drawer open ${isCentered ? "creation-modal" : "edit-sidebar"} ${isProfile ? "profile-editor-modal" : ""} ${ui.drawer.type === "lead" ? "lead-grid-modal" : ""} ${["request-detail","lead"].includes(ui.drawer.type) ? "request-review-modal" : ""}" role="dialog" aria-modal="true" aria-labelledby="drawer-title" tabindex="-1">
      <div class="drawer-head">
        <div>
          <span class="eyebrow">${ui.drawer.type === "request-detail" ? "Review" : isCreation ? "Create" : "Details"}</span>
          <h2 id="drawer-title">${titleMap[ui.drawer.type]}</h2>
        </div>
        <button class="icon-button" id="close-drawer" aria-label="Close ${titleMap[ui.drawer.type]}" title="Close" ${isProfile && isMutationPending() ? "disabled" : ""}>${icons.close}</button>
      </div>
      ${isProfile ? renderAppNotice() : ""}
      ${drawerBody()}
    </aside>
  `;
}

function isCreationDrawer() {
  if (!ui.drawer) return false;
  if (ui.drawer.type === "profile") return !ui.drawer.profileId;
  return ["request", "special-request", "department", "department-member", "rotation", "status", "lead"].includes(ui.drawer.type);
}

function drawerBody() {
  if(ui.drawer.type==="rotation-range")return rotationRangeDrawer();
  if(ui.drawer.type==="rotation-range-remove")return rotationRangeRemoveDrawer();
  if(ui.drawer.type==="special-request")return specialLeaveRequestDrawer();
  if(ui.drawer.type==="special-detail")return specialLeaveDetailDrawer();
  if (ui.drawer.type === "shift") return shiftDrawer();
  if (ui.drawer.type === "person") return personDrawer();
  if (ui.drawer.type === "onboarding") return onboardingDrawer();
  if (ui.drawer.type === "profile") return profileDrawer();
  if (ui.drawer.type === "request") return requestDrawer();
  if (ui.drawer.type === "request-detail") return requestDetailDrawer();
  if (ui.drawer.type === "calendar-day") return calendarDayDrawer();
  if (ui.drawer.type === "low-day-work") return lowDayWorkDrawer();
  if (ui.drawer.type === "holidays") return renderHolidayList();
  if (ui.drawer.type === "holiday-selection" || ui.drawer.type === "holiday-selection-remove") return holidaySelectionDrawer();
  if (ui.drawer.type === "clear-worked-day") return clearWorkedDayDrawer();
  if (ui.drawer.type === "events") return eventsDrawer();
  if (ui.drawer.type === "event" || ui.drawer.type === "event-remove") return eventFormDrawer();
  if (ui.drawer.type === "low-day-book") return lowDayBookingDrawer();
  if (ui.drawer.type === "holiday" || ui.drawer.type === "holiday-remove") return publicHolidayDrawer();
  if (ui.drawer.type === "lead") return leadDrawer();
  if (ui.drawer.type === "coverage") return coverageDrawer();
  if (ui.drawer.type === "department" || ui.drawer.type === "department-detail") return departmentDrawer();
  if (ui.drawer.type === "department-member") return departmentMemberDrawer();
  if (ui.drawer.type === "rotation" || ui.drawer.type === "rotation-detail") return rotationDrawer();
  if (ui.drawer.type === "rotation-paste") return rotationPasteDrawer();
  if (ui.drawer.type === "rotation-delete") return rotationDeleteDrawer();
  if (ui.drawer.type === "rotation-future") return rotationFutureDrawer();
  if (ui.drawer.type === "status" || ui.drawer.type === "status-detail") return statusDrawer();
  return "";
}

function canManageLowDay(profile) {
  return Boolean(state.lowDaysEnabled && profile && !isRolePreviewActive()
    && (isAdmin() || canManageProfileDepartment(profile)));
}

function teamLowDayCredits(profiles) {
  const ids = new Set(profiles.filter((profile) => isAdmin() || canManageProfileDepartment(profile)).map((profile) => profile.id));
  return state.lowDayCredits.filter((credit) => ids.has(credit.profileId) && lowDayStatus(credit) !== "taken")
    .sort((first, second) => first.dueDate.localeCompare(second.dueDate));
}

const lowDayLabels = { open: "Available", due: "Due soon", overdue: "Overdue", booked: "Booked", taken: "Taken" };

function renderLowDayRow(credit) {
  const status = lowDayStatus(credit);
  return `<div class="calendar-workflow-row">
    <div>
      <span>${credit.holidayName ? `${escapeHtml(credit.holidayName)} · Holiday credit` : `Worked ${credit.workedDate}`} · Use by ${credit.dueDate}</span>
      ${credit.replacementDate ? `<span>Replacement on ${credit.replacementDate}</span>` : ""}
    </div>
    <span class="low-day-state ${status}">${lowDayLabels[status]}</span>
  </div>`;
}

function renderMyLowDays(profile) {
  if(timeOffUI?.enabled())return timeOffUI.renderProfile(profile);
  const credits = state.lowDayCredits.filter((credit) => credit.profileId === profile.id);
  const available = credits.filter((credit) => ["open", "due"].includes(lowDayStatus(credit))).length;
  return `<section class="list-panel calendar-workflow-panel" aria-labelledby="my-low-days-title">
    <div class="team-section-head"><h2 id="my-low-days-title">Low Days</h2><span>${available} available</span></div>
    ${credits.length ? credits.map((credit) => renderLowDayRow(credit)).join("") : '<p class="hint">No replacement days earned.</p>'}
  </section>`;
}

function unevenHolidayAllocations(departments, profiles) {
  const teams = departments.filter((team) => canManageDepartment(team.id) && !isDepartmentContainer(state, team.id));
  const alerts = [];
  for (const rows of holidayBatches().values()) {
    for (const team of teams) {
      const people = profiles.filter((profile) => profileTeamIds(state, profile).includes(team.id) && (rows[0].eligibleProfileIds ? rows[0].eligibleProfileIds.includes(profile.id) : countryEligible(profile,rows[0].eligibleCountries)));
      if (!rows.some((holiday) => people.some((profile) => holiday.profileIds.includes(profile.id)))) continue;
      const groups = new Map();
      for (const profile of people) {
        const count = rows.filter((holiday) => holiday.profileIds.includes(profile.id)
          && scheduleFor(profile.id, holiday.date).id === "public_holiday").length;
        if (!groups.has(count)) groups.set(count, []);
        groups.get(count).push(profile.name);
      }
      if (groups.size > 1) alerts.push({ team: team.name, name: rows[0].name, groups });
    }
  }
  return alerts;
}

function negativeAnnualBalances(profiles) {
  return profiles.filter(profile=>isAdmin() || canManageProfileDepartment(profile)).map(profile=>{
    const year=profile.annualBalanceYear || annualYear();
    const balances=(state.annualBalances || []).filter(balance=>balance.profileId===profile.id && balance.year>=year && balance.remaining<0)
      .map(({year,remaining})=>({year,remaining}));
    if(profile.remainingVacationDays<0 && !balances.some(balance=>balance.year===year)) balances.push({year,remaining:profile.remainingVacationDays});
    return {profile,balances:balances.sort((a,b)=>b.year-a.year)};
  }).filter(item=>item.balances.length).sort((a,b)=>a.profile.name.localeCompare(b.profile.name));
}

function staffingDepartments(){return visibleDepartments().filter(d=>!d.isContainer&&!state.departments.some(c=>c.parentDepartmentId===d.id));}
function staffingRows(dates,absences=[],profileIds=absences.map(a=>a.profileId)){
  const teams=new Set(state.profiles.filter(p=>profileIds.includes(p.id)).flatMap(p=>profileTeamIds(state,p)));
  const departmentIds=staffingDepartments().filter(d=>teams.has(d.id)).map(d=>d.id);
  return staffingCoverage(state,{dates,absences,departmentIds});
}
function staffingWarnings(dates,absences=[],profileIds=absences.map(a=>a.profileId)){return renderStaffingWarnings(state,staffingRows(dates,absences,profileIds));}
function renderTeamStaffing(){
  if(!state.staffing?.enabled)return '';
  const scope=ui.peopleDepartmentId==='all'?staffingDepartments():staffingDepartments().filter(d=>departmentScopeIds(ui.peopleDepartmentId).includes(d.id));
  const dates=datesBetween(ui.staffingFrom,ui.staffingThrough),rules=state.staffing.rules.filter(r=>scope.some(d=>d.id===r.departmentId));
  return `<section class="list-panel staffing-team-panel"><h2>Shift staffing alerts</h2><form id="staffing-alert-range" class="time-off-controls"><label>From<input name="from" type="date" required value="${ui.staffingFrom}"></label><label>Through<input name="through" type="date" required min="${ui.staffingFrom}" value="${ui.staffingThrough}"></label><button class="ghost">Show alerts</button></form><div class="alert-scope-tags">${scope.map(d=>`<span>${escapeHtml(d.name)}</span>`).join('')}</div>${rules.length?renderStaffingWarnings(state,staffingCoverage(state,{departmentIds:scope.map(d=>d.id),dates}),{empty:true}):'<p class="hint">Alerts off for these departments.</p>'}</section>`;
}
function renderTeamAlerts(credits, holidayAlerts, motion, annualAlerts = []) {
  if(timeOffUI?.enabled())return `<section id="team-alerts-panel" role="tabpanel" aria-labelledby="team-alerts-tab">${renderTeamStaffing()}${annualAlerts.length?`<section class="annual-balance-alerts"><h2>Negative Annual balances</h2>${annualAlerts.map(({profile,balances})=>`<button class="annual-balance-alert" data-open-drawer="person" data-profile-id="${profile.id}">${profileName(profile)} · ${balances.map(b=>`${b.year}: ${b.remaining}`).join(" · ")}</button>`).join("")}</section>`:""}${timeOffUI.owed(visibleProfiles().filter(p=>(ui.peopleDepartmentId==="all"||profileBelongsToDepartment(p,ui.peopleDepartmentId))&&(isAdmin()||canManageProfileDepartment(p))))}</section>`;
  const people = [...new Set(credits.map((credit) => credit.profileId))].map((id) => byId(state.profiles, id))
    .filter(Boolean).sort((a, b) => a.name.localeCompare(b.name));
  const selected = people.some(({ id }) => id === ui.lowDayPerson) ? ui.lowDayPerson : "";
  const filtered = selected ? credits.filter(({ profileId }) => profileId === selected) : credits;
  const attention = annualAlerts.length + credits.filter(credit=>["due","overdue"].includes(lowDayStatus(credit))).length + holidayAlerts.length;
  const scope = byId(state.departments,ui.peopleDepartmentId)?.name || "All teams";
  return `<section class="team-directory-panel${motion}" id="team-alerts-panel" role="tabpanel" aria-labelledby="team-alerts-tab">
    <header class="team-view-heading"><span class="team-view-icon" aria-hidden="true">${icons.activity}</span><div><h2>Team alerts</h2><p>${escapeHtml(scope)} · Annual balances, replacement deadlines and public holidays</p></div><span class="team-alert-summary ${attention ? "attention" : "clear"}">${attention ? `${attention} need attention` : "No urgent alerts"}</span></header>
    ${annualAlerts.length ? `<section class="annual-balance-alerts" aria-label="Negative Annual balances"><h2>Negative Annual balances</h2><div class="annual-alert-grid">${annualAlerts.map(({profile,balances})=>`<button class="annual-balance-alert" data-open-drawer="person" data-profile-id="${profile.id}"><div class="avatar">${avatar(profile)}</div><div><strong>${profileName(profile)}</strong>${balances.map(balance=>`<span>${balance.year} Annual · <b>${balance.remaining} days</b></span>`).join("")}</div><small>View profile</small></button>`).join("")}</div></section>` : ""}
    ${holidayAlerts.length ? `<section class="holiday-alerts" aria-label="Uneven public holidays">
      <h2>Uneven public holidays</h2>
      ${holidayAlerts.map(({ team, name, groups }) => `<div class="calendar-workflow-row">
        <div><strong>${escapeHtml(name)} · ${escapeHtml(team)}</strong>
          ${[...groups].sort(([a], [b]) => b - a).map(([count, names]) =>
            `<span>${escapeHtml(names.join(", "))} received <b>${count} ${count === 1 ? "day" : "days"}</b></span>`).join("")}
        </div></div>`).join("")}
    </section>` : ""}
    <div class="team-section-head low-day-alert-head"><h2>${icons.scheduler} Replacement days</h2>
      ${people.length ? `<select id="replacement-person-filter" aria-label="Filter replacement days by person">
        <option value="">All people</option>
        ${people.map(({ id, name }) => `<option value="${id}" ${selected === id ? "selected" : ""}>${escapeHtml(name)}</option>`).join("")}
      </select>` : ""}
      ${!isRolePreviewActive() ? '<button class="ghost" data-view="scheduler">Open Scheduler</button>' : ""}
    </div>
    ${filtered.length ? `<div class="replacement-card-grid">${filtered.map(renderReplacementCard).join("")}</div>`
      : '<p class="hint">No open or upcoming replacement days for this team.</p>'}
  </section>`;
}

function renderReplacementCard(credit) {
  const profile = byId(state.profiles, credit.profileId);
  const status = lowDayStatus(credit);
  const date = (label, value, icon) => `<div>${icon}<span><small>${label}</small><time datetime="${value}">${formatDate(value)} ${value.slice(0, 4)}</time></span></div>`;
  return `<article class="replacement-card ${status}">
    <header><div class="avatar">${avatar(profile)}</div><strong>${profileName(profile)}</strong>
      <span class="low-day-state ${status}">${lowDayLabels[status]}</span></header>
    <div class="replacement-card-dates">
      ${date(credit.holidayName ? escapeHtml(credit.holidayName) : "Worked", credit.workedDate, icons.activity)}
      ${date("Use by", credit.dueDate, icons.scheduler)}
      ${credit.replacementDate ? date("Booked for", credit.replacementDate, icons.weekend) : ""}
    </div>
    ${canManageLowDay(profile) ? `<button type="button" class="ghost" data-open-drawer="low-day-book" data-credit-id="${credit.id}"
      aria-label="Manage replacement day for ${escapeHtml(profile.name)} ${credit.holidayName ? escapeHtml(credit.holidayName) : `worked ${credit.workedDate}`}">${["open", "due"].includes(status) ? "Book" : "Review"}</button>` : ""}
  </article>`;
}

function canOverrideDayOff(profile, date) {
  if(timeOffUI?.enabled()&&(state.timeOff.grants.some(g=>g.profileId===profile?.id&&g.workedDate===date)||state.timeOff.requests.some(r=>r.profileId===profile?.id&&r.days.some(d=>d.date===date&&d.status==='worked'))))return false;
  return canManageLowDay(profile) && canConfirmWorkedDay(state, profile.id, date)
    && (state.holidaySelectionEnabled || !["vacation", "sick"].includes(scheduleFor(profile.id, date).id));
}

function protectedDailyShift(profileId, date) {
  const shift = scheduleFor(profileId, date);
  return (timeOffUI?.enabled() && (shift.id === "public_holiday" || state.timeOff.grants.some(g=>g.profileId===profileId&&g.workedDate===date)))
    || ["low_day", "vacation"].includes(shift.id) || isSpecialLeave(shift.id) || shift.confirmedWork
    || (!state.holidayShiftOverridesEnabled && shift.id === "public_holiday"
      && publicHolidayForProfile(state, profileId, date)?.batchId);
}

function renderWorkedDayAction(profile, date) {
  if(timeOffUI?.enabled()){
    const request=state.timeOff.requests.find(r=>r.profileId===profile.id&&r.days.some(d=>d.date===date&&['pending','approved','worked'].includes(d.status)));
    const grant=state.timeOff.grants.find(g=>g.profileId===profile.id&&g.assignedDate===date);
    const review=request?`<button type="button" class="ghost wide" data-wf-review="${request.id}">Review time-off request</button>`:'';
    const work='';
    if(grant)return review+(canManageProfileDepartment(profile)&&!isRolePreviewActive()?`<button type="button" class="ghost wide" data-wf-return-grant="${grant.id}">Return holiday day to balance</button>`:'')+work;
    if(request&&['vacation','low_day'].includes(scheduleFor(profile.id,date).id))return review+work;
  }
  if(isSpecialLeave(scheduleFor(profile.id,date).id)) {
    const request=state.specialLeave.requests.find(r=>r.profileId===profile.id&&r.status==='approved'&&r.chargedDates.includes(date));
    return '<p class="hint">Manage this date in Requests → Special Leave. Annual and Sick balances stay separate.</p>'
      +(request&&visibleSpecialRequest(request.id)?`<button type="button" class="ghost wide" data-open-drawer="special-detail" data-request-id="${request.id}">View Special Leave request</button>`:"");
  }
  if (!canManageLowDay(profile)) return "";
  const credit = workedDayCredit(state, profile.id, date)
    || state.lowDayCredits.find((item) => item.profileId === profile.id && item.replacementDate === date);
  if (credit) return `<button type="button" class="ghost wide" data-open-drawer="low-day-book" data-credit-id="${credit.id}">View Low Days credit</button>`;
  if (!canOverrideDayOff(profile, date)) {
    const status = scheduleFor(profile.id, date);
    const message = ["vacation", "sick", "low_day"].includes(status.id)
      ? `This date is recorded as ${displayStatusLabel(status)}.`
      : date > cairoDate() ? "Work can be recorded on or after this date." : "";
    if (!message) return "";
    return `<div class="shift-low-day-context"><strong>Low Days</strong><p class="hint">${escapeHtml(message)}</p></div>`;
  }
  return `<p class="hint">Saving a working shift here automatically creates its Low Day.</p>`;
}

function lowDayWorkDrawer() {
  const profile = byId(state.profiles, ui.drawer.profileId);
  const date = ui.drawer.date;
  if (!canOverrideDayOff(profile, date)) return '<p class="hint">This date is unavailable for confirmation.</p>';
  const shift = scheduleFor(profile.id, date);
  const holiday = publicHolidayForProfile(state, profile.id, date);
  const selected = ui.drawer.workStatus || shift.id;
  const choices = ["morning", "midday", "night", "ground"].map((id) => byId(state.statuses, id)).filter((item) => item?.kind === "working");
  return `<form class="drawer-form" id="low-day-work-form">
    <div class="detail-line"><span>Employee</span><strong>${profileName(profile)}</strong></div>
    <div class="detail-line"><span>Worked date</span><strong>${date}</strong></div>
    <div class="detail-line"><span>Reason</span><strong>${escapeHtml(holiday?.name || displayStatusLabel(shift))}</strong></div>
    <div class="detail-line"><span>Take replacement by</span><strong>${(timeOffUI?.enabled()&&state.timeOff.grants.find(g=>g.profileId===profile.id&&g.assignedDate===date)?.dueDate)||addDays(date, state.lowDayExpiryDays || 30)}</strong></div>
    ${timeOffUI?.enabled()&&holiday?'<p class="hint">The existing Holiday Day returns to your balance; no extra Low Day is created.</p>':""}
    ${shift.id === "vacation" ? '<p class="hint">Any recorded Annual charge for this day will be returned to its year’s balance.</p>' : ""}
    <fieldset class="worked-shift-picker"><legend>Shift worked</legend>
      <div class="status-choice-grid">
        ${choices.map((status) => `<label class="status-choice ${status.id}" title="${escapeHtml(status.label)}">
          <input type="radio" name="statusId" value="${status.id}" aria-label="${escapeHtml(status.label)}"
            required ${status.id === selected ? "checked" : ""}>
          <span>${statusIcons[status.id]}</span>
        </label>`).join("")}
      </div>
    </fieldset>
    <label>Note<textarea name="note" maxlength="500">${escapeHtml(ui.drawer.workNote ?? (shift.kind === "working" ? shift.note : "") ?? "")}</textarea></label>
    <button class="primary wide" ${isMutationPending() ? "disabled" : ""}>Save Worked Day</button>
  </form>`;
}

function lowDayBookingDrawer() {
  const credit = byId(state.lowDayCredits, ui.drawer.creditId);
  const profile = byId(state.profiles, credit?.profileId);
  if (!credit || !canManageLowDay(profile)) return '<p class="hint">This credit is unavailable.</p>';
  const dates = availableReplacementDates(state, credit);
  const status = lowDayStatus(credit);
  const selected = ui.drawer.bookingDate ?? credit.replacementDate ?? "";
  const first = addDays(credit.workedDate, 1);
  const firstMonth = first.slice(0, 7), lastMonth = credit.dueDate.slice(0, 7);
  const initial = (selected || (todayIso < first ? first : todayIso > credit.dueDate ? credit.dueDate : todayIso)).slice(0, 7);
  const month = ui.drawer.bookingMonth || initial;
  const monthStart = `${month}-01`;
  const offset = weekdayIndex(monthStart);
  const count = dateDiff(monthStart, `${addMonths(month, 1)}-01`);
  const eligible = new Set(dates);
  const dateLabel = (date) => parseDate(date).toLocaleDateString("en-GB", { weekday:"long", day:"numeric", month:"long", year:"numeric" });
  return `<form class="drawer-form" id="low-day-book-form">
    ${renderLowDayRow(credit)}
    <div class="detail-line"><span>Employee</span><strong>${profileName(profile)}</strong></div>
    <div class="detail-line"><span>Earned for</span><strong>${credit.holidayName ? "Holiday days owed"
      : credit.reason === "public_holiday" ? "Public holiday work" : "Working a day off"}</strong></div>
    <input type="hidden" name="date" value="${escapeHtml(selected)}">
    <section class="replacement-calendar" aria-label="Replacement date">
      <header class="calendar-head"><strong aria-live="polite">${formatMonthYear(monthStart)}</strong><div class="calendar-nav">
        <button type="button" class="icon-button" data-low-day-month="${addMonths(month,-1)}" aria-label="Previous replacement month" ${month <= firstMonth ? "disabled" : ""}>${icons.chevron}</button>
        <button type="button" class="icon-button next" data-low-day-month="${addMonths(month,1)}" aria-label="Next replacement month" ${month >= lastMonth ? "disabled" : ""}>${icons.chevron}</button>
      </div></header>
      <div class="replacement-weekdays" aria-hidden="true">${["Mon","Tue","Wed","Thu","Fri","Sat","Sun"].map(day=>`<span>${day}</span>`).join("")}</div>
      <div class="replacement-date-grid">${Array.from({length:offset},()=>'<span aria-hidden="true"></span>').join("")}${Array.from({length:count},(_,index)=>{
        const date=addDays(monthStart,index), enabled=eligible.has(date), chosen=date===selected;
        return `<button type="button" class="replacement-day ${chosen ? "selected" : ""}" data-low-day-date="${date}" aria-label="${dateLabel(date)}" aria-pressed="${chosen}" ${date===todayIso ? 'aria-current="date"' : ""} ${!enabled || isMutationPending() ? "disabled" : ""}>${index+1}</button>`;
      }).join("")}</div>
      <p class="hint">Choose a bright working day. Dim dates are unavailable. Past dates within this credit’s window can be recorded.</p>
    </section>
    <output id="low-day-selected" aria-live="polite">${selected ? `Selected: ${dateLabel(selected)}` : "Choose a working day"}</output>
    <p class="hint" id="low-day-coverage" aria-live="polite"></p>
    ${selected?staffingWarnings([selected],[{profileId:profile.id,date:selected}]):""}
    ${status === "taken" ? '<p class="hint">This replacement day has been taken and remains in the history.</p>' : `<button class="primary wide" id="save-low-day-booking" ${isMutationPending() || !eligible.has(selected) ? "disabled" : ""}>Save Replacement Day</button>`}
    ${!dates.length && status !== "taken" ? '<p class="hint">There are no eligible scheduled working days within this credit’s window.</p>' : ""}
    ${status === "booked" ? `<button type="button" class="ghost wide" id="cancel-low-day-booking" ${isMutationPending() ? "disabled" : ""}>Cancel Booking</button>` : ""}
  </form>`;
}

function holidayBatches() {
  const batches = new Map();
  for (const holiday of state.publicHolidays || []) {
    if (!holiday.batchId) continue;
    if (!batches.has(holiday.batchId)) batches.set(holiday.batchId, []);
    batches.get(holiday.batchId).push(holiday);
  }
  return batches;
}

function renderHolidaySelectionBar() {
  const { cells, batchId, startDate, endDate } = ui.holidaySelection;
  return `<section class="holiday-selection-bar list-panel" aria-label="Public Holiday mode">
    <div class="team-section-head">
      <div><h2>${batchId ? "Edit Public Holiday" : "Public Holiday mode"}</h2>
        <p class="hint">Select a date header for everyone shown, or select individual shifts.</p>
      </div>
      <button type="button" class="ghost" data-open-drawer="holidays">Saved Holidays</button>
    </div>
    ${countryChoices("holidayCountry", ui.holidaySelection.eligibleCountries || countries.map(([id])=>id), false, true)}
    <div class="holiday-selection-controls">
      <form id="holiday-date-range">
        <label>From<input type="date" name="startDate" value="${startDate}" required></label>
        <label>Through<input type="date" name="endDate" min="${startDate}" value="${endDate}" required></label>
        <button class="ghost" type="submit" ${schedulerProfiles().length ? "" : "disabled"}>Select Range</button>
      </form>
      <div class="holiday-selection-actions">
        <output aria-live="polite">${cells.size} ${cells.size === 1 ? "shift" : "shifts"} selected</output>
        <button type="button" class="ghost" id="cancel-holiday-selection">Cancel</button>
        <button type="button" class="primary" data-open-drawer="holiday-selection" ${cells.size ? "" : "disabled"}>Review Holiday</button>
      </div>
    </div>
  </section>`;
}

function renderHolidayList() {
  if (!canManageSystemSettings()) return "";
  const batches = [...holidayBatches()];
  const legacy = state.publicHolidays.filter((holiday) => !holiday.batchId);
  return `<div class="drawer-stack">
    ${state.holidaySelectionEnabled ? (ui.holidaySelection ? "" : '<button type="button" class="primary" id="new-holiday-selection">New holiday</button>')
      : '<button type="button" class="primary" data-open-drawer="holiday">Add Public Holiday</button>'}
    ${batches.map(([id, rows]) => `<div class="calendar-workflow-row">
      <div><strong>${escapeHtml(rows[0].name)}</strong>
        <span>${rows[0].date}${rows.length > 1 ? ` to ${rows.at(-1).date}` : ""} · ${rows.length} ${rows.length === 1 ? "date" : "dates"}</span>
      </div>
      <button type="button" class="ghost" data-edit-holiday-batch="${id}" aria-label="Edit ${escapeHtml(rows[0].name)}">Edit</button>
      <button type="button" class="danger" data-open-drawer="holiday-selection-remove" data-batch-id="${id}" aria-label="Remove ${escapeHtml(rows[0].name)}">Remove</button>
    </div>`).join("")}
    ${legacy.map((holiday) => `<div class="calendar-workflow-row">
      <div><strong>${escapeHtml(holiday.name)}</strong>
        <span>${holiday.date} · ${holiday.dayOff ? "Day off" : "Scheduled coverage"}</span>
        <span>${holiday.organizationWide ? "Entire organization" : escapeHtml(holiday.departmentIds.map((id) => byId(state.departments, id)?.name || "Removed team").join(", "))}</span>
      </div>
      <button type="button" class="ghost" data-open-drawer="holiday" data-holiday-id="${holiday.id}" aria-label="Edit ${escapeHtml(holiday.name)}">Edit</button>
      <button type="button" class="danger" data-open-drawer="holiday-remove" data-holiday-id="${holiday.id}" aria-label="Remove ${escapeHtml(holiday.name)}">Remove</button>
    </div>`).join("")}
    ${batches.length || legacy.length ? "" : '<p class="hint">No public holidays added.</p>'}
  </div>`;
}

function holidaySelectionDrawer() {
  if (!canManageSystemSettings()) return "";
  if (ui.drawer.type === "holiday-selection-remove") {
    const rows = holidayBatches().get(ui.drawer.batchId);
    if (!rows) return "";
    return `<form class="drawer-form" id="remove-holiday-selection-form">
      <p>Remove ${escapeHtml(rows[0].name)} from its ${rows.length} selected ${rows.length === 1 ? "date" : "dates"}?</p>
      <button class="danger wide" ${isMutationPending() ? "disabled" : ""}>Remove Public Holiday</button>
    </form>`;
  }
  const selection = ui.holidaySelection;
  if (!selection?.cells.size) return "";
  const dates = new Set([...selection.cells].map((cell) => cell.split("/")[0]));
  const allocations = holidayAllocation(selectedHolidayCells(selection), [...selection.profileIds], 0);
  const days = selection.days ?? Math.max(1, ...allocations.map(({ daysOff }) => daysOff));
  return `<form class="drawer-form" id="save-holiday-selection-form">
    <label>Holiday name<input name="name" required maxlength="100" value="${escapeHtml(selection.name)}"></label>
    ${countryChoices("holidayCountry", selection.eligibleCountries || countries.map(([id])=>id), false, true)}
    <div class="detail-line"><span>Selected shifts</span><strong>${selection.cells.size} across ${dates.size} ${dates.size === 1 ? "date" : "dates"}</strong></div>
    ${state.holidayEntitlementsEnabled ? `<label>Holiday days per person<input type="number" name="days" min="1" max="365" required value="${days}"></label>
      <p class="hint">Each person receives one Low Days credit per unallocated day. Use the credits by
        ${addDays([...dates].sort().at(-1), selection.expiryDays || state.lowDayExpiryDays)}.</p>
      <div id="holiday-allocation-preview" aria-live="polite">${renderHolidayAllocation(selection, days)}</div>` : ""}
    <p class="hint">Existing leave and confirmed work keep their recorded status.</p>
    <button class="primary wide" ${isMutationPending() ? "disabled" : ""}>Save Public Holiday</button>
  </form>`;
}

function selectedHolidayCells(selection) {
  return [...selection.cells].map((key) => {
    const [date, profileId] = key.split("/");
    return { date, profileId };
  });
}

function renderHolidayAllocation(selection, days) {
  const allocations = holidayAllocation(selectedHolidayCells(selection), [...selection.profileIds], days)
    .sort((first, second) => second.owed - first.owed);
  return `<ul class="holiday-allocation-list">${allocations.map(({ profileId, daysOff, owed }) => `<li>
    <strong>${escapeHtml(byId(state.profiles, profileId)?.name || "Employee")}</strong>
    <span>${daysOff} allocated · <b>${owed} ${owed === 1 ? "credit" : "credits"}</b></span>
  </li>`).join("")}</ul>`;
}

function clearWorkedDayDrawer() {
  const { profileId, date } = ui.drawer;
  const credit = workedDayCredit(state, profileId, date);
  if (!credit || !canManageLowDay(byId(state.profiles, profileId)) || !editableDate(date)) return "";
  return `<form id="clear-worked-day-form" class="drawer-form">
    <p>Clear the worked shift for ${escapeHtml(byId(state.profiles, profileId).name)} on ${date}?</p>
    <p class="hint">The unused Low Days credit will be removed and the previous schedule restored. Any Annual day returned when work was recorded will be deducted again.</p>
    <button class="danger wide" ${isMutationPending() ? "disabled" : ""}>Clear Override</button>
    <button type="button" class="ghost wide" data-open-drawer="shift" data-profile-id="${profileId}" data-date="${date}">Keep worked shift</button>
  </form>`;
}
function publicHolidayDrawer() {
  if (!state.lowDaysEnabled || !canManageSystemSettings()) return "";
  const saved = byId(state.publicHolidays, ui.drawer.holidayId);
  const holiday = ui.drawer.holidayDraft || saved;
  const scoped = holiday && !holiday.organizationWide;
  if (ui.drawer.type === "holiday-remove") {
    return saved ? `<form class="drawer-form" id="holiday-remove-form">
      <p>Remove ${escapeHtml(saved.name)} on ${saved.date}? The schedule will use the regular rotation and any saved daily changes.</p>
      <button class="danger wide" ${isMutationPending() ? "disabled" : ""}>Remove Public Holiday</button>
      <button type="button" class="ghost wide" data-open-drawer="holiday" data-holiday-id="${saved.id}">Keep Holiday</button>
    </form>` : "";
  }
  return `<form class="drawer-form" id="public-holiday-form">
    <label>Holiday name<input name="name" maxlength="100" required value="${escapeHtml(holiday?.name || "")}"></label>
    ${countryChoices("eligibleCountry", holiday?.eligibleCountries || countries.map(([id])=>id), false, true)}
    <label>Observed date<input name="date" type="date" required value="${holiday?.date || cairoDate()}"></label>
    <label>Schedule treatment<select name="treatment">
      <option value="off" ${holiday?.dayOff === false ? "" : "selected"}>Day off</option>
      <option value="coverage" ${holiday?.dayOff === false ? "selected" : ""}>Scheduled coverage</option>
    </select></label>
    <label>Applies to<select name="scope">
      <option value="all" ${scoped ? "" : "selected"}>Entire organization</option>
      <option value="teams" ${scoped ? "selected" : ""}>Selected teams</option>
    </select></label>
    <fieldset class="department-memberships" id="holiday-teams" ${scoped ? "" : "hidden"}>
      <legend>Affected teams</legend>
      ${assignableDepartments(state).map((team) => `<label><input name="team" type="checkbox" value="${team.id}" ${holiday?.departmentIds.includes(team.id) ? "checked" : ""}>${escapeHtml(team.name)}</label>`).join("")}
    </fieldset>
    <p class="hint">Scheduled coverage keeps regular shifts. Day off applies where a daily change has not already been set.</p>
    <button class="primary wide" ${isMutationPending() ? "disabled" : ""}>Save Public Holiday</button>
    ${saved ? `<button type="button" class="ghost wide" data-open-drawer="holiday-remove" data-holiday-id="${saved.id}">Remove Holiday</button>` : ""}
  </form>`;
}

function scopedEvents(departmentIds, start = "", end = "") {
  if (!state.scheduleEvents?.length) return [];
  const visibleIds = new Set(visibleDepartments().map((team) => team.id));
  const scope = new Set(departmentIds.filter((id) => visibleIds.has(id)));
  return state.scheduleEvents.filter((event) =>
    (event.organizationWide || event.departmentIds.some((id) => scope.has(id)))
    && (!start || event.endsOn >= start) && (!end || event.startsOn <= end));
}

function renderEventDateMarker(events) {
  if (!events.length) return "";
  return `<em class="schedule-event-label" title="${escapeHtml(events.map((event) => event.title).join(", "))}">
    ${escapeHtml(events[0].title)}${events.length > 1 ? ` +${events.length - 1}` : ""}
  </em>`;
}

function canEditScheduleEvent(event) {
  if (!state.eventsEnabled || isRolePreviewActive()) return false;
  if (isAdmin()) return true;
  if (!isLead()) return false;
  if (!event) return assignableDepartments(state).some((team) => canManageDepartment(team.id));
  if (dataStore.mode === "supabase") return event.editable === true;
  return !event.organizationWide && event.departmentIds.every(canManageDepartment);
}

function renderEventRows(events, editable = false) {
  return events.map((event) => `<div class="calendar-workflow-row">
    <div><strong>${escapeHtml(event.title)}</strong>
      <span>${event.startsOn === event.endsOn ? event.startsOn : `${event.startsOn} to ${event.endsOn}`}</span>
    </div>
    ${editable && canEditScheduleEvent(event) ? `<button class="ghost" data-open-drawer="event" data-event-id="${event.id}"
      aria-label="Edit ${escapeHtml(event.title)}">Edit</button>` : ""}
  </div>`).join("");
}

function eventsDrawer() {
  const events = scopedEvents(departmentScopeIds(ui.selectedDepartmentId));
  return `<div class="drawer-stack">
    ${canEditScheduleEvent() ? '<button class="primary wide" data-open-drawer="event">New Event</button>' : ""}
    ${events.length ? renderEventRows(events, true) : '<p class="hint">No events for this team.</p>'}
  </div>`;
}

function eventFormDrawer() {
  const saved = byId(state.scheduleEvents, ui.drawer.eventId);
  if (!canEditScheduleEvent(saved) || (ui.drawer.eventId && !saved)) return "";
  const teams = assignableDepartments(state).filter((team) => canManageDepartment(team.id));
  const scope = new Set(departmentScopeIds(ui.selectedDepartmentId));
  const defaults = teams.filter((team) => scope.has(team.id)).map((team) => team.id);
  const item = ui.drawer.eventDraft || saved || {
    startsOn: ui.startDate || todayIso, endsOn: ui.startDate || todayIso, departmentIds: defaults,
    organizationWide: isAdmin() && !defaults.length
  };
  if (ui.drawer.type === "event-remove") {
    return `<form id="event-remove-form" class="drawer-form">
      <p>Remove ${escapeHtml(saved.title)} from the schedule?</p>
      <button class="danger wide" ${isMutationPending() ? "disabled" : ""}>Remove Event</button>
      <button type="button" class="ghost wide" data-open-drawer="event" data-event-id="${saved.id}">Keep Event</button>
    </form>`;
  }
  return `<form id="event-form" class="drawer-form">
    <label>Event name<input name="title" maxlength="100" required value="${escapeHtml(item.title || "")}"></label>
    <div class="form-grid two">
      <label>Starts<input name="startsOn" type="date" required value="${item.startsOn}"></label>
      <label>Ends<input name="endsOn" type="date" min="${item.startsOn}" required value="${item.endsOn}"></label>
    </div>
    ${isAdmin() ? `<label>Applies to<select name="scope">
      <option value="teams" ${item.organizationWide ? "" : "selected"}>Selected teams</option>
      <option value="all" ${item.organizationWide ? "selected" : ""}>Entire organization</option>
    </select></label>` : ""}
    <fieldset class="department-memberships" id="event-teams" ${item.organizationWide ? "hidden" : ""}>
      <legend>Affected teams</legend>
      ${teams.map((team) => `<label><input name="team" type="checkbox" value="${team.id}" ${item.departmentIds.includes(team.id) ? "checked" : ""}>${escapeHtml(team.name)}</label>`).join("")}
    </fieldset>
    <button class="primary wide" ${isMutationPending() ? "disabled" : ""}>Save Event</button>
    ${saved ? `<button type="button" class="ghost wide" data-open-drawer="event-remove" data-event-id="${saved.id}">Remove Event</button>` : ""}
  </form>`;
}

function coverageDrawer() {
  const department = byId(state.departments, ui.selectedDepartmentId);
  const profiles = schedulerProfiles();
  const groups = coverageGroupsForDate(profiles, ui.drawer.date);
  const target = coverageTargetForDepartment(department);
  const events = scopedEvents(departmentScopeIds(department.id), ui.drawer.date, ui.drawer.date);
  const holidays = scheduleHolidaysForDate(ui.drawer.date, profiles);
  return `
    <div class="drawer-stack">
      <p class="hint">${formatDay(ui.drawer.date)}, ${formatDate(ui.drawer.date)} coverage for ${department.name}.</p>
      ${renderStaffingWarnings(state,staffingRows([ui.drawer.date],[],profiles.map(p=>p.id)))}
      ${events.length ? `<section aria-label="Events on this date">${renderEventRows(events, true)}</section>` : ""}
      ${holidays.length ? `<section aria-label="Public holidays on this date">${holidays.map((holiday) => `<div class="calendar-workflow-row">
        <div><strong>${escapeHtml(holiday.name)}</strong></div>
        ${!holiday.announcement && canManageSystemSettings() ? `<button type="button" class="danger"
          ${holiday.batchId ? `data-open-drawer="holiday-selection-remove" data-batch-id="${holiday.batchId}"`
            : `data-open-drawer="holiday-remove" data-holiday-id="${holiday.id}"`}>Remove holiday</button>` : ""}
      </div>`).join("")}</section>` : ""}
      <div class="coverage-summary-card ${groups.available.length < target ? "low" : ""}">
        <span>Available</span>
        <strong>${groups.available.length} / ${target}</strong>
        <em>${groups.available.length < target ? "Below target" : "Target covered"}</em>
      </div>
      ${coverageGroup("Available", groups.available)}
      ${coverageGroup("On Ground", groups.away)}
      ${coverageGroup("Unavailable", groups.unavailable)}
    </div>
  `;
}

function coverageGroup(label, entries) {
  return `
    <div class="coverage-group">
      <div class="detail-line"><span>${label}</span><strong>${entries.length}</strong></div>
      ${entries.length ? entries.map(({ profile, schedule }) => `
        <button class="coverage-person" data-open-drawer="shift" data-profile-id="${profile.id}" data-date="${ui.drawer.date}">
          <div class="avatar">${avatar(profile)}</div>
          <div>
            <strong>${profileName(profile)}</strong>
            <span>${displayStatusLabel(schedule)}</span>
          </div>
        </button>
      `).join("") : `<p class="hint">No people in this group.</p>`}
    </div>
  `;
}

function shiftDrawer() {
  const profile = byId(state.profiles, ui.drawer.profileId);
  const schedule = scheduleFor(profile.id, ui.drawer.date);
  const lead = leadForProfileDate(profile, ui.selectedDepartmentId, ui.drawer.date);
  const canEdit = canManageProfileDepartment(profile) && editableDate(ui.drawer.date)
    && (!protectedDailyShift(profile.id, ui.drawer.date) || canOverrideDayOff(profile,ui.drawer.date) || !!workedDayCredit(state,profile.id,ui.drawer.date));
  const workCredit = workedDayCredit(state, profile.id, ui.drawer.date);
  const canClearWorked = (timeOffUI?.enabled()&&state.timeOff.grants.some(g=>g.profileId===profile.id&&g.workedDate===ui.drawer.date)&&canManageLowDay(profile)) || state.holidayEntitlementsEnabled && workCredit && !workCredit.replacementDate
    && canManageLowDay(profile) && editableDate(ui.drawer.date);
  const rotation = activeRotation(profile.id, ui.drawer.date);
  const rotationStatus = schedule.rotationStatus;
  const existingOverride = state.scheduleOverrides.find((entry) => entry.profileId === profile.id && entry.date === ui.drawer.date);
  const pendingVacation = pendingAnnualForWorkingDate(profile.id, ui.drawer.date, schedule);
  const dayRequests = new Set(state.vacationRequests.filter((request) =>
    request.profileId === profile.id && request.startDate <= ui.drawer.date && request.endDate >= ui.drawer.date
  ).map((request) => request.id));
  const history = relatedAuditEntries((entry) =>
    (entry.entityType === "schedule_override" && entry.entityId === existingOverride?.id)
    || (entry.entityType === "vacation_request" && dayRequests.has(entry.entityId))
  );
  return `
    <form id="shift-form" class="drawer-form">
      <div class="person-summary">
        <div class="avatar large">${avatar(profile)}</div>
        <div class="person-summary-copy">
          <strong>${profileName(profile)}</strong>
          <span>${formatDay(ui.drawer.date)} ${formatDate(ui.drawer.date)}</span>
          <small>${displayScheduleSource(schedule.source)}</small>
        </div>
      </div>
      ${pendingVacation ? `
        <button type="button" class="request-context pending" data-open-drawer="request-detail" data-request-id="${pendingVacation.id}">
          <strong>${pendingVacation.timeOff?"Pending time-off request":"Pending annual request"}</strong>
          <span>${pendingVacation.startDate} to ${pendingVacation.endDate}</span>
        </button>
      ` : ""}
      ${lead ? `<div class="current-lead-chip">${icons.lead}<strong>Lead</strong><span>${escapeHtml(lead.department.name)}</span></div>` : ""}
      <div class="detail-line"><span>Rotation default</span><strong>${displayStatusLabel(rotationStatus) || "No rotation"}</strong></div>
      <div class="detail-line"><span>Override</span><strong>${existingOverride ? displayStatusLabel(schedule) : "None"}</strong></div>
      ${renderWorkedDayAction(profile, ui.drawer.date)}
      <div class="shift-status-picker">
        ${renderDailyStatusGroups("statusId", lead ? "" : schedule.id, canEdit)}
      </div>
      <div class="form-grid two">
        <label>Apply from<input name="startDate" type="date" value="${ui.drawer.date}" ${canEdit ? "" : "disabled"}></label>
        <label>Apply to<input name="endDate" type="date" value="${ui.drawer.date}" ${canEdit ? "" : "disabled"}></label>
      </div>
      <label>Note<textarea name="note" ${canEdit ? "" : "disabled"}>${displayScheduleNote(schedule.note || "")}</textarea></label>
      <p class="hint">${workCredit?.replacementDate
        ? (lowDayStatus(workCredit) === "taken" ? "This worked shift’s replacement day has already been taken."
          : "Cancel the booked replacement in Team Alerts before clearing this worked shift.")
        : workCredit ? "Clearing this worked shift also removes its unused Low Days credit."
          : schedule.id === "low_day" ? "Manage this replacement day in Team Alerts."
            : isSpecialLeave(schedule.id) ? "Manage this date through Requests → Special Leave."
            : canEdit ? "Saving creates a manual daily change. Sick and On Ground live here; annual leave is approved through requests."
              : "This date or department is locked for your role."}</p>
      <button class="primary wide" ${canEdit ? "" : "disabled"}>Save Daily Change</button>
      ${canManageProfileDepartment(profile) ? `<button type="button" class="ghost wide" data-open-drawer="rotation-detail" data-profile-id="${profile.id}" data-rotation-id="${rotation?.id || ""}">${rotation ? "Edit Weekly Rotation" : "Create Weekly Rotation"}</button>` : ""}
      <button type="button" class="danger wide" id="clear-override" ${existingOverride && (canEdit || canClearWorked) ? "" : "disabled"}>Clear Override</button>
      ${renderMiniActivity(history)}
    </form>
  `;
}

function renderDailyStatusGroups(inputName, selectedStatusId, canEdit) {
  return dailyStatusGroups().map((group) => `
    <div class="status-choice-group">
      <span class="eyebrow">${group.label}</span>
      <div class="status-choice-grid">
        ${group.statuses.map((status) => `
          <label class="status-choice ${status.id}">
            <input type="radio" name="${inputName}" value="${status.id}" data-kind="${status.kind}" ${status.id === selectedStatusId ? "checked" : ""} ${canEdit ? "" : "disabled"}>
            <span>${statusIcons[status.id] || icons.scheduler}${displayStatusLabel(status)}</span>
          </label>
        `).join("")}
      </div>
    </div>
  `).join("");
}

function personDrawer() {
  const profile = byId(state.profiles, ui.drawer.profileId);
  const isSoleAdminProfile = roleForProfile(profile) === "admin";
  const departmentSummary = profileDepartmentNames(profile).join(", ") || "Unassigned";
  const vacationRequests = vacationRequestsForProfile(profile.id).slice(0, 4);
  return `
    <div class="drawer-stack">
      <div class="person-summary">
        <div class="avatar large">${avatar(profile)}</div>
        <div><strong>${profileName(profile)}</strong><span>${escapeHtml(profile.title)}</span></div>
      </div>
      <div class="detail-line"><span>Departments</span><strong>${departmentSummary}</strong></div>
      <div class="detail-line"><span>Email</span><strong>${profile.email}</strong></div>
      <div class="detail-line"><span>Hierarchy role</span><strong>${hierarchyLevelLabel(profile.seniorityLevel)}</strong></div>
      <div class="detail-line"><span>Role</span><strong>${profile.userId ? roleForProfile(profile) : "Unclaimed"}</strong></div>
      <div class="detail-line"><span>Based in</span><strong class="profile-country">${countryFlag(profile.basedIn)}${countryLabel(profile.basedIn)}</strong></div>
      <div class="detail-line"><span>Annual</span><strong class="${profile.remainingVacationDays < 0 ? "annual-negative" : ""}">${profile.remainingVacationDays} / ${profile.yearlyVacationDays+(profile.annualCarriedDays || 0)}${profile.remainingVacationDays < 0 ? " · Negative balance" : ""}</strong></div>
      <div class="detail-line"><span>Account</span><strong>${profile.userId ? "Linked" : "Not linked"}</strong></div>
      <div class="claim-panel ${profile.userId ? "claimed" : "unclaimed"}">
        <strong>${profile.userId ? "Linked profile" : "Available for linking"}</strong>
        <span>${profile.userId ? "This employee profile is connected to a sign-in account." : "An administrator can link this profile while reviewing a pending account."}</span>
      </div>
      <button class="primary wide" data-open-profile-page="${profile.id}">Open Full Profile</button>
      ${canEditProfile(profile) ? `<button class="primary wide" data-open-drawer="profile" data-profile-id="${profile.id}">${canManageProfiles() ? "Edit Profile" : currentProfile()?.id === profile.id ? "Edit My Profile" : "Edit Team"}</button>` : ""}
      ${managedDepartmentForProfile(profile) && !(isLead() && currentProfile()?.id === profile.id) ? `<button type="button" class="ghost wide" id="remove-department">Remove From ${escapeHtml(byId(state.departments, managedDepartmentForProfile(profile))?.name || "Department")}</button>` : ""}
      ${canRequestVacationFor(profile) ? `<button class="ghost wide" data-open-drawer="request" data-profile-id="${profile.id}">Create Annual Request</button>` : ""}
      ${state.specialLeave.enabled&&specialLeaveProfiles().some(p=>p.id===profile.id)?`<button class="ghost wide" data-special-profile="${profile.id}">Special Leave requests</button>`:""}
      ${canManageProfiles() && profile.userId && !isSoleAdminProfile ? `<button class="danger wide" id="unlink-profile">Unlink Account</button>` : ""}
      ${canManageProfiles() && !isSoleAdminProfile ? `<button type="button" class="danger wide" id="delete-profile">Delete Profile</button>` : ""}
      <div class="mini-activity">
        <span class="eyebrow">Annual Requests</span>
        ${vacationRequests.length ? vacationRequests.map((request) => `
          <button class="vacation-mini ${request.status}" data-open-drawer="request-detail" data-request-id="${request.id}">
            <strong>${request.status}</strong>
            <span>${request.startDate} to ${request.endDate}</span>
          </button>
        `).join("") : `<p class="hint">No annual requests for this employee yet.</p>`}
      </div>
    </div>
  `;
}

function onboardingDrawer() {
  const submission = (state.onboardingSubmissions || []).find((item) => item.userId === ui.drawer.onboardingUserId);
  if (!submission) return `<div class="drawer-stack"><p class="hint">This onboarding submission is no longer pending.</p></div>`;
  const availableProfiles = state.profiles.filter((profile) => !profile.userId);
  return `
    <form id="onboarding-approval-form" class="drawer-form">
      <div class="person-summary">
        <div class="avatar large">${avatar(submission)}</div>
        <div><strong>${escapeHtml(submission.name)}</strong><span>${escapeHtml(submission.email)}</span></div>
      </div>
      <div class="prelaunch-note">
        <strong>User-provided identity</strong>
        <span>Approval copies this name, email, and photo to the linked employee profile.</span>
      </div>
      <label>Employee profile
        <select name="profileId">
          <option value="">Create a new unassigned profile</option>
          ${availableProfiles.map((profile) => `<option value="${profile.id}">${escapeHtml(profile.name)} · ${escapeHtml(profile.employeeId)} · ${escapeHtml(profile.email)}</option>`).join("")}
        </select>
      </label>
      <p class="hint">Linking preserves the selected profile's departments, title, schedule history, balances, and employee ID. A new profile starts unassigned with Employee access and can be edited afterward.</p>
      <button class="primary wide">Approve Profile</button>
    </form>
  `;
}

function profileDrawer() {
  const profile = byId(state.profiles, ui.drawer.profileId);
  const admin = canManageProfiles();
  const own = currentProfile()?.id === profile?.id;
  const editable = profile ? canEditProfile(profile) : admin;
  const editIdentity = admin || own;
  const editTeams = profile ? canEditProfileTeams(profile) : admin;
  const editPosition = profile ? canEditHierarchy(profile) : admin;
  const teams = assignableDepartments(state).filter(d=>admin || visibleDepartments().some(visible=>visible.id===d.id));
  const initialTeams = profile ? profileTeamIds(state,profile) : [ui.drawer.departmentId || ui.selectedDepartmentId].filter(id=>teams.some(d=>d.id===id));
  const placement = profileSchedulePlacement(state,profile);
  const role = profile?.userId ? roleForProfile(profile) : "unclaimed";
  const year = profile?.annualBalanceYear || annualYear();
  const title = admin ? derivedProfileTitle(state,{...profile,departmentId:null,departmentIds:initialTeams}) : profile?.title || derivedProfileTitle(state,profile);
  return `
    <form id="profile-form" class="drawer-form profile-editor-form">
      <div class="profile-editor-body">
        <section class="profile-editor-section" aria-labelledby="profile-identity-title">
          <header><h3 id="profile-identity-title">Profile</h3></header>
          <div class="profile-identity-grid">
            <div class="photo-uploader ${editIdentity ? "" : "disabled"}" id="photo-dropzone">
              <div class="avatar large" id="photo-preview">${avatar({...profile,photo:ui.pendingPhotoDataUrl || profile?.photo})}</div>
              <div><strong>${profile?.photo ? "Change photo" : "Add photo"}</strong><span>${editIdentity ? "Choose or drop an image." : "Managed by the profile owner."}</span></div>
              <input id="photo-input" type="file" accept="image/*" aria-label="Profile photo" ${editIdentity ? "" : "disabled"}>
              <input name="photoRef" type="hidden" value="${escapeHtml(profile?.photoRef || profile?.photo || "")}">
            </div>
            <div class="profile-identity-fields">
              <label>Name<input name="name" required autocomplete="name" value="${escapeHtml(profile?.name || "")}" ${editIdentity ? "" : "disabled"}></label>
              <label>Email<input name="email" type="email" required autocomplete="email" value="${escapeHtml(profile?.email || "")}" ${admin ? "" : "disabled"}></label>
            </div>
          </div>
          ${countryChoices("basedIn", [profile?.basedIn], !admin)}
        </section>
        <section class="profile-editor-section" aria-labelledby="profile-team-title">
          <header><h3 id="profile-team-title">Team & position</h3></header>
          <fieldset class="department-memberships profile-team-choices" ${editTeams ? "" : "disabled"}>
            <legend>Teams</legend>
            ${teams.map(department=>`<label><input type="checkbox" name="departmentMembership" value="${department.id}" ${initialTeams.includes(department.id) ? "checked" : ""}><span>${escapeHtml(department.name)}</span></label>`).join("")}
          </fieldset>
          <div class="profile-position-row">
            <label>Position<select name="seniorityLevel" ${editPosition ? "" : "disabled"}>${seniorityLevels.map(([id,label])=>`<option value="${id}" ${normalizeHierarchyLevel(profile?.seniorityLevel) === id ? "selected" : ""}>${label}</option>`).join("")}</select></label>
            <div class="profile-derived-title"><span>Title <small>Automatic</small></span><output id="profile-title-preview">${escapeHtml(title)}</output></div>
          </div>
          ${state.schedulePlacementEnabled && editPosition ? `<div class="profile-schedule-placement" hidden>
            <label>Schedule placement<select name="scheduleGroupDepartmentId" aria-describedby="profile-placement-hint" disabled>
              <option value="">Hybrid</option>
              ${teams.map(team=>`<option value="${team.id}" ${team.id===placement?"selected":""}>${escapeHtml(team.name)}</option>`).join("")}
            </select></label>
            <p class="hint" id="profile-placement-hint">Chooses where this person appears in every Scheduler team view and their group in combined Rotations. Hybrid appears in each assigned team. Memberships and lead coverage stay active.</p>
          </div>` : ""}
          ${!editPosition && editTeams ? `<p class="hint">Position changes require management of all of this person’s teams.</p>` : ""}
        </section>
        <section class="profile-editor-section" aria-labelledby="profile-access-title">
          <header><h3 id="profile-access-title">Access</h3></header>
          ${admin && profile?.userId && role !== "admin" ? `<label class="profile-role-field">Role<select name="role">${["employee","lead"].map(value=>`<option value="${value}" ${role===value?"selected":""}>${value === "lead" ? "Lead" : "Employee"}</option>`).join("")}</select></label>` : `<label class="profile-role-field">Role<input value="${role === "admin" ? "Admin · sole account" : role === "unclaimed" ? "Not linked to an account" : role === "lead" ? "Lead" : "Employee"}" disabled></label>`}
        </section>
        <section class="profile-editor-section" aria-labelledby="profile-allowance-title">
          <header><h3 id="profile-allowance-title">Yearly allowance</h3><p>Recurring allowance for each new calendar year.</p></header>
          <label class="profile-balance-card"><span>Annual allowance<small>Days per year</small></span><input name="yearlyVacationDays" aria-label="Annual allowance" type="number" min="0" step="1" required value="${profile?.yearlyVacationDays ?? 21}" ${admin ? "" : "disabled"}></label>
        </section>
        <section class="profile-editor-section" aria-labelledby="profile-balance-title">
          <header><h3 id="profile-balance-title">${year} balance</h3><p>Available Annual days for ${year} only.</p></header>
          <label class="profile-balance-card"><span>Carried from ${year-1}<small>${year === 2026 ? "Opening carry · Admin entry" : "Calculated automatically"}</small></span><input name="annualCarriedDays" aria-label="Carried Annual days" type="number" step="1" required value="${profile?.annualCarriedDays || 0}" ${admin && year === 2026 ? "" : "readonly"}></label>
          <p class="hint">Total entitlement <output id="annual-entitlement">${(profile?.yearlyVacationDays ?? 21)+(profile?.annualCarriedDays || 0)}</output> days. Days left includes carry and may be negative.</p>
          <input type="hidden" name="expectedAnnualCarried" value="${profile?.annualCarriedDays || 0}">
          <label class="profile-balance-card"><span>Annual days left<small>${year} remaining</small></span><input name="remainingVacationDays" aria-label="Annual days left" type="number" step="1" required value="${profile?.remainingVacationDays ?? profile?.yearlyVacationDays ?? 21}" ${admin ? "" : "disabled"}></label>
          <input type="hidden" name="annualBalanceYear" value="${year}">
          <input type="hidden" name="expectedAnnualAllowance" value="${profile?.yearlyVacationDays ?? 21}">
          <input type="hidden" name="expectedAnnualRemaining" value="${profile?.remainingVacationDays ?? 21}">
        </section>
      </div>
      <footer class="profile-editor-actions"><button type="button" class="ghost" id="cancel-profile-edit" ${isMutationPending() ? "disabled" : ""}>Cancel</button><button class="primary" ${!editable || isMutationPending() ? "disabled" : ""}>${profile ? "Save Profile" : "Create Profile"}</button></footer>
    </form>
  `;
}

function departmentDrawer() {
  const department = byId(state.departments, ui.drawer.departmentId);
  const members = department ? visibleProfiles().filter((profile) => profileDepartmentIds(profile).includes(department.id)) : [];
  const coverageTarget = department ? coverageTargetForDepartment(department) : 1;
  const canEdit = canManageDepartments();
  const dates = datesInRange();
  const assignedLeadDays = department ? dates.filter((date) => departmentLeadForDate(department.id, date).profile).length : 0;
  const stats = department ? departmentStats(department, dates) : null;
  return `
    <form id="department-form" class="drawer-form">
      <label>Department name<input name="name" required placeholder="Department name" value="${department?.name || ""}" ${canEdit ? "" : "disabled"}></label>
      <label>Parent department<select name="parentDepartmentId" ${canEdit ? "" : "disabled"}>
        ${departmentOptions(department?.parentDepartmentId || "", { excludeId: department?.id || "", includeNone: true })}
      </select></label>
      <label>Minimum available people<input name="coverageTarget" type="number" min="0" value="${coverageTarget}" ${canEdit ? "" : "disabled"}></label>
      ${department ? `
        <div class="department-drawer-summary">
          <span><strong>${members.length}</strong> members</span>
          <span><strong>${coverageTarget}</strong> target</span>
          <span><strong>${assignedLeadDays}/${dates.length}</strong> lead days</span>
          <span><strong>${stats.pendingRequests}</strong> pending</span>
        </div>
        <div class="department-drawer-actions">
          <button type="button" class="ghost" data-go-department="${department.id}">Schedule</button>
          <button type="button" class="ghost" data-go-rotations="${department.id}">Rotations</button>
          ${canManageDepartmentMembers(department.id) ? `<button type="button" class="ghost" data-create-member="${department.id}">${icons.plus} Member</button>` : ""}
        </div>
        <div class="department-members">
          <span class="eyebrow">Members</span>
          ${members.length ? members.map((profile) => `
            <button type="button" class="department-member" data-open-drawer="person" data-profile-id="${profile.id}">
              <div class="avatar">${avatar(profile)}</div>
              <div>
                <strong>${profileName(profile)}</strong>
                <span>${profile.title} · ${profile.userId ? roleForProfile(profile) : "Unclaimed"}</span>
              </div>
            </button>
          `).join("") : `<p class="hint">No members in this department yet.</p>`}
        </div>
      ` : ""}
      <button class="primary wide" ${canEdit ? "" : "disabled"}>${department ? "Save Department" : "Create Department"}</button>
      ${department && canEdit ? `<button type="button" class="danger wide" id="delete-department">Delete Department</button>` : ""}
    </form>
  `;
}

function unassignedProfiles() {
  if (!isAdmin() && !isLead()) return [];
  return state.profiles.filter((profile) => !profileDepartmentIds(profile).length);
}

function departmentMemberDrawer() {
  const department = byId(state.departments, ui.drawer.departmentId);
  const pool = unassignedProfiles();
  if (ui.drawer.memberMode === "existing" || isLead()) {
    return `
      <form id="department-member-form" class="drawer-form">
        <div class="member-flow-head">
          <span class="eyebrow">${department?.name || "Department"}</span>
          <strong>Add Existing Profiles</strong>
          <p class="hint">Select one or more unassigned profiles and add them to this department.</p>
        </div>
        <div class="member-choice-list">
          ${pool.length ? pool.map((profile) => `
            <label class="member-pick">
              <input type="checkbox" name="profileId" value="${profile.id}">
              <div class="avatar">${avatar(profile)}</div>
              <div>
                <strong>${profileName(profile)}</strong>
                <span>${profile.title} · ${profile.email}</span>
              </div>
            </label>
          `).join("") : `<div class="empty-state compact"><strong>No unassigned profiles</strong><span>An Admin must create or unassign a profile before it can be added here.</span></div>`}
        </div>
        <button class="primary wide" ${pool.length ? "" : "disabled"}>Add Selected</button>
        <button type="button" class="ghost wide" data-member-mode="choice" data-department-id="${department?.id || ""}">Back</button>
      </form>
    `;
  }

  return `
    <div class="drawer-stack">
      <div class="member-flow-head">
        <span class="eyebrow">${department?.name || "Department"}</span>
        <strong>Add Department Member</strong>
        <p class="hint">Choose whether to assign existing unassigned profiles or create a brand new employee profile.</p>
      </div>
      <button type="button" class="member-choice-card" data-member-mode="existing" data-department-id="${department?.id || ""}">
        <strong>Assign existing profiles</strong>
        <span>${pool.length} unassigned profiles available. Multi-select is supported.</span>
      </button>
      <button type="button" class="member-choice-card" data-member-mode="new" data-department-id="${department?.id || ""}">
        <strong>Create new member</strong>
        <span>Open a new profile form already set to ${department?.name || "this department"}.</span>
      </button>
    </div>
  `;
}

function requestDrawer() {
  const fixedProfileId = ui.drawer.profileId;
  const startDate = ui.drawer.date || todayIso;
  const profiles = requestableProfiles();
  return `
    <form id="request-form" class="drawer-form">
      ${profiles.length ? `
        <label>Employee<select name="profileId">${profiles.map((profile) => `<option value="${profile.id}" ${fixedProfileId === profile.id ? "selected" : ""}>${profile.name}</option>`).join("")}</select></label>
      ` : `<p class="hint">No profiles are available for annual requests with your role.</p>`}
      <label>Start date<input name="startDate" type="date" value="${startDate}" required></label>
      <label>End date<input name="endDate" type="date" value="${addDays(startDate, 1)}" required></label>
      <label>Charge to year<select name="chargeYear">${Array.from(new Set([...(state.annualBalances || []).map(b=>b.year),annualYear(),annualYear()+1])).sort((a,b)=>b-a).map(year=>`<option value="${year}" ${year===annualYear()?"selected":""}>${year}</option>`).join("")}</select></label>
      <p class="hint">All approved working days are deducted from the selected balance year, even when the leave dates are in another year.</p>
      <label>Reason<textarea name="reason" placeholder="Optional note"></textarea></label>
      <button class="primary wide" ${profiles.length ? "" : "disabled"}>Submit Request</button>
    </form>
  `;
}

function calendarDayDrawer() {
  const profile = byId(state.profiles, ui.drawer.profileId);
  const department = byId(state.departments, profile.departmentId);
  const date = ui.drawer.date;
  const presentation = shiftPresentation(profile, date);
  const schedule = presentation.schedule;
  const rotationStatus = schedule.rotationStatus;
  const pendingVacation = pendingAnnualForWorkingDate(profile.id, date, schedule);
  const approvedVacation = vacationRequestForDate(profile.id, date, "approved");
  const holiday = publicHolidayForProfile(state, profile.id, date);
  const canRequest = canRequestVacationFor(profile);
  const schedulerDepartmentId = profileDepartmentIds(profile).find((departmentId) => canManageDepartment(departmentId)) || profile.departmentId;
  const canOpenScheduler = canManageDepartment(schedulerDepartmentId);
  return `
    <div class="drawer-stack">
      <div class="person-summary">
        <div class="avatar large">${avatar(profile)}</div>
        <div class="person-summary-copy">
          <strong>${profileName(profile)}</strong>
          <span>${profile.title}</span>
        </div>
      </div>
      <div class="calendar-day-summary ${schedule.kind} ${presentation.visualId}">
        <span class="shift-icon">${presentation.icon}</span>
        <div>
          <strong>${escapeHtml(presentation.label)}</strong>
          <span>${schedule.id === "ground" ? "Away" : schedule.kind === "working" ? "Available" : "Unavailable"} - ${presentation.source}</span>
        </div>
      </div>
      <div class="detail-line"><span>Date</span><strong>${formatDay(date)} ${formatDate(date)}</strong></div>
      ${holiday ? `<div class="detail-line"><span>Public holiday</span><strong>${escapeHtml(holiday.name)}</strong></div>` : ""}
      <div class="detail-line"><span>Teams</span><strong>${profileDepartmentNames(profile).join(", ") || "Unassigned"}</strong></div>
      <div class="detail-line"><span>Rotation default</span><strong>${displayStatusLabel(rotationStatus) || "No rotation"}</strong></div>
      <div class="detail-line"><span>Manual override</span><strong>${schedule.override ? "Yes" : "No"}</strong></div>
      ${schedule.note ? `<p class="hint">${displayScheduleNote(schedule.note)}</p>` : ""}
      ${pendingVacation ? `
        <button type="button" class="request-context pending" data-open-drawer="request-detail" data-request-id="${pendingVacation.id}">
          <strong>${pendingVacation.timeOff?"Pending time-off request":"Pending annual request"}</strong>
          <span>${pendingVacation.startDate} to ${pendingVacation.endDate}</span>
        </button>
      ` : ""}
      ${approvedVacation ? `
        <button type="button" class="vacation-mini approved" data-open-drawer="request-detail" data-request-id="${approvedVacation.id}">
          <strong>Approved annual</strong>
          <span>${approvedVacation.startDate} to ${approvedVacation.endDate}</span>
        </button>
      ` : ""}
      ${canOpenScheduler ? `<button type="button" class="ghost wide" data-open-scheduler-date="${date}" data-department-id="${schedulerDepartmentId}">Open in Scheduler</button>` : ""}
      ${ui.activeView === "scheduler" ? renderWorkedDayAction(profile, date) : ""}
      <button type="button" class="primary wide" data-open-drawer="request" data-profile-id="${profile.id}" data-date="${date}" ${canRequest ? "" : "disabled"}>Request Annual From This Day</button>
    </div>
  `;
}

function vacationImpactForRequest(request, profile) {
  const department = byId(state.departments, profile.departmentId);
  const departmentProfilesList = state.profiles.filter((item) => item.departmentId === profile.departmentId);
  const dates = datesBetween(request.startDate, request.endDate);
  const rows = dates.map((date) => {
    const schedule = scheduleFor(profile.id, date);
    const coverage = coverageForDate(departmentProfilesList, date);
    const target = coverageTargetForDepartment(department);
    const changesToVacation = request.status === "pending"
      ? isAnnualEligibleSchedule(schedule)
      : schedule.id === "vacation";
    const availableAfter = request.status === "pending" && changesToVacation && schedule.id !== "ground"
      ? Math.max(0, coverage.available - 1)
      : coverage.available;
    return { date, schedule, coverage, target, changesToVacation, availableAfter };
  });
  const changedRows = rows.filter((row) => row.changesToVacation);
  const lowCoverageRows = rows.filter((row) => row.changesToVacation && row.target > 0 && row.availableAfter < row.target);
  const deductedDays = request.status === "pending" ? changedRows.length : request.deductedDays;
  const recordedCharges = request.status !== "pending" && Object.keys(request.deductedDaysByYear || {}).length ? request.deductedDaysByYear : annualCharges(changedRows.map(row=>row.date),request.chargeYear);
  const yearBalances = annualBalanceImpact(state, profile, changedRows.map(row => row.date), recordedCharges);
  if (request.status !== "pending") yearBalances.forEach(part => { part.after = part.before; });
  return {
    rows,
    changedRows,
    lowCoverageRows,
    deductedDays,
    yearBalances
  };
}

function requestDetailDrawer() {
  const request = byId(state.vacationRequests, ui.drawer.requestId);
  const profile = byId(state.profiles, request.profileId);
  const department = byId(state.departments, profile.departmentId);
  const impact = vacationImpactForRequest(request, profile);
  const approvable = request.status === "pending" && canManageProfileDepartment(profile);
  const enoughBalance = impact.yearBalances.every(part => part.after !== null);
  const negativeBalance = impact.yearBalances.some(part => part.after < 0);
  const hasCoverageRisk = impact.lowCoverageRows.length > 0;
  const events = scopedEvents(profileTeamIds(state, profile), request.startDate, request.endDate);
  return `
    <div class="drawer-stack vacation-approval">
      <div class="person-summary approval-person">
        <div class="avatar large">${avatar(profile)}</div>
        <div>
          <strong>${profileName(profile)}</strong>
          <span class="approval-title">${profile.title}</span>
          <span>${department?.name || "No department"}</span>
        </div>
      </div>
      <div class="approval-status ${request.status}">
        <div>
          <span>${request.status}</span>
          <strong>${request.startDate} to ${request.endDate}</strong>
        </div>
        <em>${impact.deductedDays} work days</em>
      </div>
      ${impact.yearBalances.map(part => `<div class="approval-balance ${part.after === null || part.after < 0 ? "low" : ""}">
        <span><strong>${part.year}</strong> Annual balance: ${part.before ?? "Unavailable"}</span>
        <span><strong>-${part.days}</strong> scheduled work days</span>
        <span><strong>${part.after ?? "Review required"}</strong> ${request.status === "pending" ? "after decision" : "remaining"}</span>
      </div>`).join("")}
      ${!enoughBalance ? `<p class="form-error">The selected balance year is unavailable. Ask Admin to review it.</p>` : ""}
      ${negativeBalance ? '<p class="annual-negative" role="status">Approval is allowed. This request leaves a negative Annual balance, flagged on the profile.</p>' : ""}
      ${hasCoverageRisk ? `<div class="approval-risk"><strong>${impact.lowCoverageRows.length} coverage risk${impact.lowCoverageRows.length === 1 ? "" : "s"}</strong><span>Approval drops available people below target on highlighted dates.</span></div>` : ""}
      <p class="hint">${escapeHtml(request.reason || "No reason provided.")}</p>
      ${events.length ? `<section class="drawer-stack" aria-labelledby="approval-events-title">
        <h3 id="approval-events-title">Scheduled events</h3>
        ${renderEventRows(events)}
      </section>` : ""}
      ${staffingWarnings(impact.rows.map(r=>r.date),request.status==="pending"?impact.rows.filter(r=>r.changesToVacation).map(r=>({profileId:profile.id,date:r.date})):[],[profile.id])}
      ${renderVacationTeamImpact(request, profile, department, impact)}
      <div class="impact-section">
        <div class="section-title">
          <span class="eyebrow">Schedule Impact</span>
          <strong>${impact.changedRows.length ? `${impact.changedRows.length} dates become Annual` : "No working days affected"}</strong>
        </div>
        <div class="impact-list">
          ${impact.rows.map((row) => renderVacationImpactRow(row, request.status, profile.id)).join("")}
        </div>
      </div>
      <button class="primary wide" data-approve-request="${request.id}" ${approvable && enoughBalance && impact.deductedDays > 0 ? "" : "disabled"}>Approve & Deduct</button>
      <button class="danger wide" data-reject-request="${request.id}" ${approvable ? "" : "disabled"}>Reject Request</button>
    </div>
  `;
}

function renderVacationTeamImpact(request, requestedProfile, department, impact) {
  if (!department || !impact.rows.length) return "";
  const team = visibleProfiles()
    .filter((profile) => profileBelongsToDepartment(profile, department.id))
    .sort((a, b) => {
      if (a.id === requestedProfile.id) return -1;
      if (b.id === requestedProfile.id) return 1;
      return a.name.localeCompare(b.name);
    });
  if (!team.length) return "";
  return `
    <section class="leave-team-impact" aria-labelledby="leave-team-impact-title">
      <div class="section-title">
        <span class="eyebrow">Team Rotation Impact</span>
        <strong id="leave-team-impact-title">${department.name} team</strong>
      </div>
      <p class="hint">Resolved shifts across the requested dates. The outlined row previews this request as Annual.</p>
      <div class="leave-impact-scroll">
        <div class="leave-impact-grid" style="--impact-days: ${impact.rows.length}">
          <div class="leave-impact-corner">Team</div>
          ${impact.rows.map((row) => {
            const low = row.changesToVacation && row.target > 0 && row.availableAfter < row.target;
            const available = request.status === "pending" && row.changesToVacation ? row.availableAfter : row.coverage.available;
            return `
              <div class="leave-impact-date ${low ? "low" : ""}">
                <span>${formatDay(row.date)}</span>
                <strong>${formatDate(row.date)}</strong>
                <small>${available}/${row.target || "-"}</small>
                ${renderEventDateMarker(scopedEvents(profileTeamIds(state, requestedProfile), row.date, row.date))}
              </div>
            `;
          }).join("")}
          ${team.map((profile) => `
            <div class="leave-impact-person ${profile.id === requestedProfile.id ? "requested" : ""}">
              <div class="avatar">${avatar(profile)}</div>
              <span>${profileName(profile)}</span>
            </div>
            ${impact.rows.map((row) => {
              const presentation = shiftPresentation(profile, row.date, department.id);
              const current = presentation.schedule;
              const projected = profile.id === requestedProfile.id && request.status === "pending" && row.changesToVacation;
              const status = projected ? byId(state.statuses, "vacation") || current : current;
              const visualId = projected ? status.id : presentation.visualId;
              const icon = projected ? statusIcons[status.id] || icons.scheduler : presentation.icon;
              const label = projected ? displayStatusLabel(status) : presentation.label;
              return `
                <div class="leave-impact-shift ${visualId} ${projected ? "projected" : ""}" title="${escapeHtml(profile.name)}, ${formatDate(row.date)}: ${escapeHtml(projected ? `${presentation.label} to Annual` : label)}">
                  <span class="shift-icon">${icon}</span>
                  <small>${escapeHtml(label)}</small>
                </div>
              `;
            }).join("")}
          `).join("")}
        </div>
      </div>
    </section>
  `;
}

function renderVacationImpactRow(row, requestStatus, profileId) {
  const profile = byId(state.profiles, profileId);
  const presentation = shiftPresentation(profile, row.date, profile.departmentId);
  const isLowAfter = row.target > 0 && row.availableAfter < row.target;
  const afterText = requestStatus === "pending" && row.changesToVacation
    ? `${row.availableAfter}/${row.target || "-"} after`
    : `${row.coverage.available}/${row.target || "-"} available`;
  const impactText = row.changesToVacation
    ? requestStatus === "pending" ? `${presentation.label} to Annual` : "Annual recorded"
    : `${presentation.label} unchanged`;
  return `
    <button type="button" class="impact-row ${row.changesToVacation ? "changes" : ""} ${isLowAfter ? "low" : ""}" data-open-drawer="shift" data-profile-id="${profileId}" data-date="${row.date}">
      <span class="shift-icon">${presentation.icon}</span>
      <div>
        <strong>${formatDay(row.date)} ${formatDate(row.date)}</strong>
        <span>${escapeHtml(impactText)}</span>
      </div>
      <em><b>${afterText}</b>${isLowAfter ? "Below target" : "Coverage"}</em>
    </button>
  `;
}

function leadGridAssignments(){return ui.drawer.assignments||[{departmentId:activeDrawerDepartmentId(),date:ui.drawer.date}];}
function leadDrawer() {
  const rows=leadGridAssignments(),choices=ui.drawer.choices||{},replacement=ui.drawer.replacement;
  const departmentId=ui.drawer.departmentId||rows[0].departmentId,dates=[...new Set(rows.filter(r=>r.departmentId===departmentId).map(r=>r.date))].sort();
  ui.drawer.departmentId=departmentId;
  const teams=[...new Set(rows.map(r=>r.departmentId))],people=leadCandidates(departmentId),canEdit=!isRolePreviewActive()&&(ui.schedulerEditMode||replacement)&&canManageDepartment(departmentId);
  const picked=date=>Object.hasOwn(choices,departmentId+'/'+date)?choices[departmentId+'/'+date]:replacement?undefined:(schedulerLeadDraftForDate(departmentId,date)||dailyLeadOverrideForDate(departmentId,date))?.profileId||'';
  return `<div id="lead-grid-editor" class="drawer-stack"><div class="lead-grid-toolbar"><div class="filter-group">${teams.map(id=>`<button type="button" class="segment ${id===departmentId?'active':''}" data-lead-team="${id}">${escapeHtml(byId(state.departments,id)?.name)}</button>`).join('')}</div><span class="hint">${Object.keys(choices).length} / ${rows.length} selected</span></div>
    <form id="lead-form" class="drawer-stack"><div class="time-off-grid-scroll"><table class="time-off-grid lead-choice-grid"><thead><tr><th>People</th>${dates.map(date=>`<th data-lead-date="${date}">${weekdayDate(date)}${!replacement?`<button type="button" class="ghost ${picked(date)===''?'active':''}" data-lead-weekly="${date}" title="Use weekly rotation (${escapeHtml(departmentLeadForDateLogic(state,departmentId,date,{useDailyOverride:false}).profile?.name||'Unassigned')})" ${canEdit&&editableDate(date)?'':'disabled'}>Weekly rotation</button>`:''}</th>`).join('')}</tr></thead><tbody>${people.map(p=>`<tr><th>${profileName(p)}</th>${dates.map(date=>{const shift=scheduleFor(p.id,date),presentation=shiftPresentation(p,date,departmentId),selected=picked(date)===p.id,allowed=canEdit&&editableDate(date)&&isScheduleLeadAvailable(shift);return `<td><button type="button" class="time-off-cell ${selected?'lead':presentation.visualId} ${selected?'selected':''}" data-lead-pick="${p.id}" data-date="${date}" aria-pressed="${selected}" ${allowed?'':'disabled'}><span class="shift-icon">${selected?icons.lead:presentation.icon}</span><strong>${selected?'Lead':escapeHtml(presentation.label)}</strong></button></td>`;}).join('')}</tr>`).join('')}</tbody></table></div><div class="time-off-controls"><button class="primary" ${canEdit&&Object.keys(choices).length&&!isMutationPending()?'':'disabled'}>${replacement?'Save leads':'Stage leads'}</button>${replacement?'<button class="ghost" id="skip-lead-replacement" type="button">Skip for now</button>':''}</div></form></div>`;
}
function bindLeadGrid(){
  const editor=document.querySelector('#lead-grid-editor');if(!editor)return;
  editor.querySelector('#lead-form').addEventListener('submit',saveLead);
  const refresh=focus=>{const scroll=editor.querySelector('.time-off-grid-scroll'),position=[scroll.scrollLeft,scroll.scrollTop];editor.outerHTML=leadDrawer();bindLeadGrid();const next=document.querySelector('#lead-grid-editor .time-off-grid-scroll');next.scrollLeft=position[0];next.scrollTop=position[1];if(focus)document.querySelector(focus)?.focus({preventScroll:true});};
  editor.querySelectorAll('[data-lead-pick]').forEach(button=>button.addEventListener('click',()=>{if(isMutationPending()||isRolePreviewActive())return;ui.drawer.choices||={};const key=ui.drawer.departmentId+'/'+button.dataset.date;if(ui.drawer.choices[key]===button.dataset.leadPick)delete ui.drawer.choices[key];else ui.drawer.choices[key]=button.dataset.leadPick;refresh(`[data-lead-pick="${button.dataset.leadPick}"][data-date="${button.dataset.date}"]`);}));
  editor.querySelectorAll('[data-lead-weekly]').forEach(button=>button.addEventListener('click',()=>{ui.drawer.choices||={};ui.drawer.choices[ui.drawer.departmentId+'/'+button.dataset.leadWeekly]='';refresh(`[data-lead-weekly="${button.dataset.leadWeekly}"]`);}));
  editor.querySelectorAll('[data-lead-team]').forEach(button=>button.addEventListener('click',()=>{ui.drawer.departmentId=button.dataset.leadTeam;refresh();}));
  editor.querySelector('#skip-lead-replacement')?.addEventListener('click',()=>{ui.drawer=ui.drawer.returnDrawer||null;render();});
}

function renderBulkShiftRow(profile, date, canEdit) {
  const schedule = scheduleFor(profile.id, date);
  canEdit = canEdit && schedule.id !== "low_day";
  const existingOverride = state.scheduleOverrides.find((entry) => entry.profileId === profile.id && entry.date === date);
  const pendingVacation = pendingAnnualForWorkingDate(profile.id, date, schedule);
  const availabilityLabel = schedule.id === "ground" ? "Away" : schedule.kind === "working" ? "Available" : "Unavailable";
  const sourceClass = schedule.source.toLowerCase().replace(/\s+/g, "-");
  const rotationStatusId = schedule.rotationStatus?.id || schedule.id;
  return `
    <div class="bulk-shift-row ${existingOverride ? "has-override" : ""}" data-bulk-row data-profile-id="${profile.id}" data-original-status="${schedule.id}" data-clear-status="${rotationStatusId}">
      <div class="bulk-shift-row-head">
        <div class="avatar">${avatar(profile)}</div>
        <div class="bulk-person">
          <strong>${profileName(profile)}</strong>
          <span>${profile.title}</span>
        </div>
        <div class="bulk-current ${sourceClass}">
          <strong>${displayStatusLabel(schedule)}</strong>
          <span>${availabilityLabel} - ${displayScheduleSource(schedule.source)}</span>
        </div>
      </div>
      <input type="hidden" name="original-${profile.id}" value="${schedule.id}">
      <div class="bulk-status-options">
        ${renderDailyStatusGroups(`status-${profile.id}`, schedule.id, canEdit)}
      </div>
      ${pendingVacation ? `<button type="button" class="request-context pending compact" data-open-drawer="request-detail" data-request-id="${pendingVacation.id}"><strong>${pendingVacation.timeOff?"Pending time off":"Pending annual"}</strong><span>${pendingVacation.startDate} to ${pendingVacation.endDate}</span></button>` : ""}
      <div class="bulk-row-controls">
        <input name="note-${profile.id}" placeholder="Note" value="${escapeHtml(existingOverride?.note || "")}" ${canEdit ? "" : "disabled"}>
        <label class="clear-toggle ${existingOverride ? "" : "disabled"}">
          <input type="checkbox" name="clear-${profile.id}" ${canEdit && existingOverride ? "" : "disabled"}>
          <span>Clear</span>
        </label>
      </div>
    </div>
  `;
}

function rotationDrawer() {
  const rangeCandidate=byId(state.rotationRanges,ui.drawer.sourceRangeId||ui.drawer.rotationId);
  ui.drawer.profileId ||= rangeCandidate?.profileId||byId(state.rotationVersions,ui.drawer.rotationId)?.profileId||departmentProfiles()[0]?.id;
  ui.drawer.leadDepartmentId=rotationEditTeam(byId(state.profiles,ui.drawer.profileId),ui.drawer.leadDepartmentId||personRotationDraft(ui.drawer.profileId)?.leadDepartmentId||rangeCandidate?.departmentId);
  const editingRange=rangeCandidate?.departmentId===ui.drawer.leadDepartmentId&&editableDate(rangeCandidate.effectiveStart)?rangeCandidate:null;
  if(editingRange&&!ui.drawer.initialized){ui.drawer.sourceRangeId=editingRange.id;ui.drawer.effectiveStart||=editingRange.effectiveStart;ui.drawer.effectiveEnd??=editingRange.effectiveEnd;ui.drawer.endOverride=true;}
  if(rangeCandidate&&!editingRange&&!ui.drawer.initialized&&!isRolePreviewActive()&&canManageProfileDepartment(byId(state.profiles,rangeCandidate.profileId))){ui.drawer.sourceRangeId=undefined;ui.drawer.effectiveStart=ui.rotationLeadEffectiveStart<todayIso&&!isAdmin()?todayIso:ui.rotationLeadEffectiveStart;ui.drawer.effectiveEnd=rangeCandidate.effectiveEnd;ui.drawer.endOverride=true;}
  const rotation = editingRange || byId(state.rotationVersions, ui.drawer.rotationId) || displayedRotation(ui.drawer.profileId);
  const departmentEditableProfiles = state.profiles.filter(canManageProfileDepartment);
  const selectedProfileId = ui.drawer.profileId || rotation?.profileId || departmentEditableProfiles.find((profile) => profileBelongsToDepartment(profile, ui.selectedDepartmentId))?.id || departmentEditableProfiles[0]?.id;
  const selectedProfile = byId(state.profiles, selectedProfileId);
  const canEdit = Boolean(selectedProfile && canEditRotationProfile(selectedProfile));
  ui.drawer.profileId = selectedProfileId;
  const staged = ui.drawer.correcting ? null : personRotationDraft(selectedProfileId);
  if (!ui.drawer.initialized) {
    ui.drawer.patternDraft ||= staged?.pattern ? [...staged.pattern] : sanitizeRotationPattern(rotation?.pattern);
    ui.drawer.effectiveStart = staged?.effectiveStart || ui.drawer.effectiveStart || null;
    ui.drawer.effectiveEnd = staged?.effectiveEnd ?? ui.drawer.effectiveEnd ?? null;
    ui.drawer.endOverride=staged?.endOverride||ui.drawer.endOverride||false;
    ui.drawer.alsoRange=staged?.alsoRange;ui.drawer.alsoLeadDaysByDepartment=staged?.alsoLeadDaysByDepartment;ui.drawer.applyPrimary=staged?.applyPrimary;
    ui.drawer.sourceRangeId=staged?.sourceRangeId||ui.drawer.sourceRangeId;
    ui.drawer.sourceVersionId ||= staged?.sourceVersionId;
    ui.drawer.sourceEffectiveStart ||= staged?.sourceEffectiveStart;
    ui.drawer.sourcePattern ||= staged?.sourcePattern;
    ui.drawer.action ||= staged?.action === "move" ? "move" : "save";
    ui.drawer.preserveLeads ||= staged?.preserveLeads || false;
    ui.drawer.leadDays = editingRange?.leadDays ? [...editingRange.leadDays] : staged?.leadDays ? [...staged.leadDays] : weeklyLeadPattern(state.departmentLeadRotations,
      ui.drawer.leadDepartmentId, ui.drawer.action === "move" ? rotation.effectiveStart : rotationPreviewDate(selectedProfileId, rotation))
      .map((id, day) => id === selectedProfileId && byId(state.statuses, ui.drawer.patternDraft[day])?.kind === "working");
    ui.drawer.basePattern = sanitizeRotationPattern(rotation?.pattern);
    ui.drawer.baseLeadDays = weeklyLeadPattern(state.departmentLeadRotations, ui.drawer.leadDepartmentId,
      ui.drawer.action === "move" ? rotation.effectiveStart : rotationPreviewDate(selectedProfileId, rotation)).map((id, day) => id === selectedProfileId && byId(state.statuses, ui.drawer.basePattern[day])?.kind === "working");
    ui.drawer.initialized = true;
  }
  const effectiveStart = ui.drawer.effectiveStart || ui.rotationLeadEffectiveStart;
  const pattern = sanitizeRotationPattern(ui.drawer.patternDraft || rotation?.pattern);
  ui.drawer.leadDays ||= weeklyLeadPattern(state.departmentLeadRotations, ui.drawer.leadDepartmentId, effectiveStart)
    .map((id, day) => id === selectedProfileId && byId(state.statuses, pattern[day])?.kind === "working");
  const patternStats = rotationPatternStats(pattern);
  return `
    <form id="rotation-form" class="drawer-form">
      <div class="person-summary"><div class="avatar">${avatar(selectedProfile)}</div><strong>${escapeHtml(selectedProfile?.name || "Employee")}</strong></div>
      <input type="hidden" name="profileId" value="${selectedProfileId}">
      ${isDepartmentContainer(state,ui.selectedDepartmentId)?`<label>Lead team<select id="rotation-lead-team" ${!canEdit||staged?'disabled':''}>${rotationTeams(selectedProfile).map(id=>`<option value="${id}" ${id===ui.drawer.leadDepartmentId?'selected':''}>${escapeHtml(byId(state.departments,id).name)}</option>`).join('')}</select></label><p class="hint">Shifts apply to this person everywhere. Weekly Lead choices below apply to ${escapeHtml(byId(state.departments,ui.drawer.leadDepartmentId)?.name||'their assigned team')}. Other teams keep their Lead choices.${staged?' Save or undo pending edits before switching Lead teams.':''}</p>`:''}
      <label>Effective start <span class="rotation-date-source">${ui.drawer.effectiveStart ? "Personal override" : "Page date"}</span><input name="effectiveStart" type="date" value="${effectiveStart}" ${isAdmin() ? "" : `min="${todayIso}"`} required ${canEdit ? "" : "disabled"}></label>
      ${state.rotationRangesEnabled&&ui.drawer.action!=="move"?`<label>Effective end <span class="hint">Optional, inclusive</span><input name="effectiveEnd" type="date" min="${effectiveStart}" value="${ui.drawer.endOverride?ui.drawer.effectiveEnd||"":ui.rotationEffectiveEnd||""}" ${canEdit?"":"disabled"}></label><p class="hint">An end date limits this change to that range. Saved rotations outside it stay intact. Leave blank for an ongoing version.</p><button type="button" class="ghost" id="also-person-rotation-range" ${canEdit?"":"disabled"}>${icons.copy} Also apply to range</button>`:""}
      <button type="button" class="ghost" id="use-page-rotation-date" ${canEdit ? "" : "disabled"}>Use page date</button>
      ${ui.drawer.action === "move" ? `<p class="hint">Correcting saved version ${ui.drawer.sourceEffectiveStart}. Its date will move on Save Changes; other versions are retained.</p>` : ""}
      ${ui.drawer.pastedFrom ? `<p class="hint">Copied from ${escapeHtml(ui.drawer.pastedFrom)}. Review the week before saving.</p>` : ""}
      <div class="pattern-editor">
        <div class="section-title">
          <span class="eyebrow">Repeating Pattern</span>
          <strong>${patternStats.working} working - ${patternStats.off} weekend/off</strong>
        </div>
        ${renderRotationPresetTool(pattern, canEdit)}
        <div class="pattern-slots">
          ${pattern.map((statusId, index) => patternSlot(statusId, index, canEdit)).join("")}
        </div>
      </div>
      <p class="hint">Changes preview immediately. Use Save Changes above the grid to submit all edited people together.</p>
      <button type="button" class="ghost wide" id="rotation-done">Done</button>
      <button type="button" class="ghost wide" id="discard-person-rotation" ${staged ? "" : "disabled"}>Undo this person's edits</button>
      ${rotation && isAdmin() && !isRolePreviewActive() ? `<details class="rotation-versions"><summary>Saved versions · Correct a date</summary>${state.rotationVersions.filter(row => row.profileId === selectedProfileId).sort((a,b) => b.effectiveStart.localeCompare(a.effectiveStart)).map(row => `<div><span>${row.effectiveStart}</span><button type="button" class="ghost" data-correct-rotation-date="${row.id}">Correct date</button></div>`).join("")}</details>` : ""}
      ${state.rotationRangesEnabled?`<details class="rotation-range-versions"><summary>Saved date ranges</summary>${state.rotationRanges.filter(r=>r.profileId===selectedProfileId&&(r.leadDepartmentIds||rotationLeadTeamIds(state,r.profileId,r.departmentId)).some(id=>rotationTeams(selectedProfile).includes(id))).sort((a,b)=>b.revision-a.revision).map(r=>`<div><span>${r.effectiveStart} to ${r.effectiveEnd} · ${escapeHtml(byId(state.departments,r.departmentId)?.name||'Saved range')}</span>${editableDate(r.effectiveStart)&&canEdit&&rotationTeams(selectedProfile).includes(r.departmentId)?`<button type="button" class="ghost" data-edit-rotation-range="${r.id}">Edit</button>`:''}${editableDate(r.effectiveStart)&&canEdit&&canManageDepartment(r.departmentId)?`<button type="button" class="ghost" data-open-drawer="rotation-range-remove" data-range-id="${r.id}">Remove</button>`:''}</div>`).join("")||'<p class="hint">No saved date ranges.</p>'}</details>`:""}
      ${rotation && isAdmin() && !isRolePreviewActive() ? `<button type="button" class="danger wide" data-open-drawer="rotation-delete" data-profile-id="${selectedProfileId}">Delete Rotation</button>` : ""}
    </form>
  `;
}

function rotationDeleteDrawer() {
  const profile = byId(state.profiles, ui.drawer.profileId);
  const count = state.rotationVersions.filter(item => item.profileId === profile?.id).length;
  return `<div class="drawer-stack">
    <p>Reset <strong>${escapeHtml(profile?.name || "this person")}</strong> to <strong>No Template</strong>?</p>
    <p class="hint">After Save Changes, this deletes all ${count} weekly rotation versions for this person across their departments, including older and future versions, and clears their weekly lead assignments.</p>
    <p class="hint">Daily overrides, Annual requests, balances, and the employee profile stay in place.</p>
    <button class="danger wide" id="confirm-delete-rotation" ${isAdmin() && !isRolePreviewActive() && count ? "" : "disabled"}>Stage Rotation Reset</button>
    <button class="ghost wide" data-open-drawer="rotation-detail" data-profile-id="${profile?.id || ""}">Keep Rotation</button>
  </div>`;
}

function rotationFutureDrawer() {
  const changes = ui.drawer.changes;
  return `<div class="drawer-stack">
    <p>A later saved version would take over after your selected start date.</p>
    <div class="rotation-future-list">${changes.filter(item => item.expectedFuture.rotations.length || item.expectedFuture.leads.length).map(item => `
      <div><strong>${escapeHtml(byId(state.profiles, item.profileId)?.name || "Employee")}</strong>
        <small>New start: ${item.effectiveStart}</small>
        ${item.expectedFuture.rotations.map(row => `<span>Shifts change again: ${row.effectiveStart}</span>`).join("")}
        ${item.expectedFuture.leads.map(row => `<span>Lead changes again: ${row.effectiveStart}${row.pattern.every(id => !id) ? " · Unassigned" : ""}</span>`).join("")}
      </div>`).join("")}</div>
    <p class="hint">Apply onward replaces later weekly versions for the edited people and carries their Lead choices into later team plans. Other people's shifts, unrelated Lead weekdays, daily overrides, and requests stay in place.</p>
    <button class="primary wide" id="replace-later-rotations">Apply from these dates onward</button>
    <button class="ghost wide" id="keep-later-rotations">Keep later versions</button>
    <button class="ghost wide" id="review-rotation-edits">Review edits</button>
  </div>`;
}

function rotationPasteDrawer() {
  const department = byId(state.departments, ui.drawer.departmentId);
  const profiles = departmentProfiles();
  const pattern = ui.drawer.patternDraft;
  const canEdit = canManageDepartment(department?.id) && !isRolePreviewActive();
  return `
    <form id="rotation-paste-form" class="drawer-form">
      <p>Paste ${escapeHtml(ui.drawer.pastedFrom)}'s weekly shifts to <strong>${profiles.length} people</strong> in ${escapeHtml(department?.name || "this department")}.</p>
      <label>Effective start<input name="effectiveStart" type="date" value="${ui.drawer.effectiveStart}" ${isAdmin() ? "" : `min="${todayIso}"`} required></label>
      <div class="rotation-paste-preview">${pattern.map((statusId, day) => `<div class="rotation-paste-day"><span>${weekDays[day]}</span><span class="pattern-chip ${statusId}">${statusIcons[statusId]}${escapeHtml(displayStatusLabel(byId(state.statuses, statusId)))}</span></div>`).join("")}</div>
      <p class="hint">${profiles.map((profile) => escapeHtml(profile.name)).join(", ")}</p>
      <p class="hint">Only weekday shifts are copied. Lead assignments and daily exceptions stay separate.</p>
      <button class="primary wide" ${canEdit && profiles.length ? "" : "disabled"}>Paste to ${profiles.length} people</button>
    </form>
  `;
}

function renderRotationPresetTool(pattern, canEdit) {
  return `
    <div class="rotation-presets">
      <div class="rotation-preset-save">
        <input name="presetName" placeholder="Preset name" ${canEdit ? "" : "disabled"}>
        <button type="button" class="ghost" id="save-rotation-preset" ${canEdit ? "" : "disabled"}>Save Preset</button>
      </div>
      ${rotationPresets.length ? `
        <div class="rotation-preset-list">
          ${rotationPresets.map((preset) => `
            <div class="rotation-preset-item">
              <button type="button" class="ghost" data-rotation-preset="${preset.id}" ${canEdit ? "" : "disabled"}>
                <strong>${preset.label}</strong>
                <span>${rotationPatternLabel(preset.pattern)}</span>
              </button>
              <button type="button" class="icon-button" data-delete-rotation-preset="${preset.id}" aria-label="Delete rotation preset" title="Delete preset" ${canEdit ? "" : "disabled"}>${icons.close}</button>
            </div>
          `).join("")}
        </div>
      ` : `<p class="hint">Save your current weekday pattern as a preset when you want to reuse it.</p>`}
    </div>
  `;
}

function rotationPatternLabel(pattern) {
  return sanitizeRotationPattern(pattern).map((statusId) => byId(state.statuses, statusId)?.label || statusId).join(" / ");
}

function patternSlot(statusId, index, canEdit = true) {
  const status = byId(state.statuses, statusId) || byId(state.statuses, "weekend");
  const isLead = ui.drawer?.leadDays?.[index] === true;
  return `
    <div class="pattern-slot ${Number(ui.drawer?.weekday) === index && ui.drawer?.weekday !== undefined ? "is-targeted" : ""}">
      <div class="pattern-slot-head">
        <span>${weekDays[index]}</span>
        <strong>${isLead ? "Lead" : status?.label || "Unassigned"}</strong>
      </div>
      <input type="hidden" name="patternItem" value="${status?.id || statusId || "weekend"}">
      <div class="pattern-chip-row">
        ${rotationStatuses().map((item) => `
          <button type="button" class="pattern-chip ${item.id} ${!isLead && item.id === status?.id ? "active" : ""}" data-pattern-day="${index}" data-pattern-status="${item.id}" aria-pressed="${!isLead && item.id === status?.id}" ${canEdit ? "" : "disabled"} title="${item.label}">
            ${statusIcons[item.id] || icons.scheduler}
          </button>
        `).join("")}
        <button type="button" class="pattern-chip lead ${isLead ? "active" : ""}" data-pattern-day="${index}" data-pattern-status="lead" aria-pressed="${isLead}" ${canEdit ? "" : "disabled"} title="Lead">${icons.lead}</button>
      </div>
    </div>
  `;
}

function normalizeWeekPattern(pattern = defaultWeekPattern) {
  return normalizeWeekPatternLogic(pattern, defaultWeekPattern);
}

function rotationPatternStats(pattern) {
  return sanitizeRotationPattern(pattern).reduce((stats, statusId) => {
    const status = byId(state.statuses, statusId);
    if (status?.kind === "working") stats.working += 1;
    else stats.off += 1;
    return stats;
  }, { working: 0, off: 0 });
}

function updatePatternChipSelection(container, statusId) {
  container?.querySelectorAll("[data-pattern-status]").forEach((button) => {
    const active = button.dataset.patternStatus === statusId;
    button.classList.toggle("active", active);
    button.setAttribute("aria-pressed", String(active));
  });
}

function updateRotationDrawerPattern(pattern) {
  const normalized = sanitizeRotationPattern(pattern);
  document.querySelectorAll(".pattern-slot").forEach((slot, index) => {
    const status = byId(state.statuses, normalized[index]) || byId(state.statuses, "weekend");
    if (status.kind !== "working" && ui.drawer.leadDays) ui.drawer.leadDays[index] = false;
    const label = slot.querySelector(".pattern-slot-head strong");
    const input = slot.querySelector('input[name="patternItem"]');
    const isLead = ui.drawer?.leadDays?.[index] === true;
    if (label) label.textContent = isLead ? "Lead" : displayStatusLabel(status);
    if (input) input.value = status.id;
    updatePatternChipSelection(slot, isLead ? "lead" : status.id);
  });
  const stats = rotationPatternStats(normalized);
  const summary = document.querySelector(".pattern-editor .section-title strong");
  if (summary) summary.textContent = `${stats.working} working - ${stats.off} weekend/off`;
  stageRotationDrawer();
}

function stageRotationDrawer() {
  const drawer = ui.drawer;
  if (!drawer || !drawer.initialized || isRolePreviewActive() || !canManageProfileDepartment(byId(state.profiles, drawer.profileId))) return;
  const draft = { departmentId: ui.selectedDepartmentId, profileId: drawer.profileId,
    leadDepartmentId:drawer.leadDepartmentId,
    pattern: [...drawer.patternDraft], leadDays: [...drawer.leadDays], effectiveStart: drawer.effectiveStart || null,
    effectiveEnd:drawer.action==="move"?null:drawer.endOverride?drawer.effectiveEnd:ui.rotationEffectiveEnd,endOverride:drawer.endOverride,
    alsoRange:drawer.alsoRange,alsoLeadDaysByDepartment:drawer.alsoLeadDaysByDepartment,applyPrimary:drawer.applyPrimary,sourceRangeId:drawer.sourceRangeId,
    action: drawer.action || "save", sourceVersionId: drawer.sourceVersionId,
    sourceEffectiveStart: drawer.sourceEffectiveStart, sourcePattern: drawer.sourcePattern, preserveLeads: drawer.preserveLeads || false };
  if(draft.alsoLeadDaysByDepartment){
    const maps={...draft.alsoLeadDaysByDepartment,...(!draft.preserveLeads?{[draft.leadDepartmentId]:[...draft.leadDays]}:{})};
    draft.alsoLeadDaysByDepartment=Object.fromEntries(Object.entries(maps).map(([team,mask])=>[team,mask.map((lead,day)=>lead&&draft.pattern[day]!=='weekend')]));
  }
  const changed = draft.effectiveEnd||draft.alsoRange||draft.sourceRangeId||!latestRotationForProfile(drawer.profileId) || draft.effectiveStart || draft.action === "move"
    || JSON.stringify(draft.pattern) !== JSON.stringify(drawer.basePattern)
    || JSON.stringify(draft.leadDays) !== JSON.stringify(drawer.baseLeadDays);
  const previous = structuredClone(ui.rotationDrafts);
  ui.rotationDrafts = ui.rotationDrafts.filter(item => item.departmentId !== draft.departmentId || item.profileId !== draft.profileId);
  if (changed) {
    const date = draft.effectiveStart || ui.rotationLeadEffectiveStart;
    // A fresh explicit choice takes precedence over an earlier unsaved choice.
    ui.rotationDrafts.forEach(other => {
      if (!draft.alsoRange&&!other.alsoRange&&(other.leadDepartmentId||other.departmentId)===(draft.leadDepartmentId||draft.departmentId)&&other.departmentId === draft.departmentId && (other.effectiveStart || ui.rotationLeadEffectiveStart) === date && (other.effectiveEnd||null)===(draft.effectiveEnd||null) && other.leadDays) {
        other.leadDays = other.leadDays.map((lead, day) => draft.leadDays[day] ? false : lead);
      }
    });
    ui.rotationDrafts.push(draft);
  }
  ui.rotationDrafts = ui.rotationDrafts.filter(item => {
    if (item.action !== "save" || item.effectiveStart || item.effectiveEnd||item.alsoRange||item.sourceRangeId||item.departmentId !== ui.selectedDepartmentId) return true;
    const saved = latestRotationForProfile(item.profileId);
    if (!saved) return true;
    const leads = weeklyLeadPattern(state.departmentLeadRotations, item.leadDepartmentId||item.departmentId, rotationPreviewDate(item.profileId, saved))
      .map((id, day) => id === item.profileId && byId(state.statuses, saved.pattern[day])?.kind === "working");
    return JSON.stringify(saved.pattern) !== JSON.stringify(item.pattern) || JSON.stringify(leads) !== JSON.stringify(item.leadDays);
  });
  try { previewRotations(); }
  catch (error) { ui.rotationDrafts = previous; notify(error.message, "error"); return; }
  persistRotationDrafts();
  refreshRotationWorkspace();
  const undo = document.querySelector("#discard-person-rotation");
  if (undo) undo.disabled = !personRotationDraft(drawer.profileId);
  const leadTeam=document.querySelector('#rotation-lead-team');
  if(leadTeam){leadTeam.disabled=Boolean(personRotationDraft(drawer.profileId));leadTeam.title=leadTeam.disabled?'Save or undo pending edits before switching Lead teams.':'';}
}

function refreshRotationWorkspace() {
  const workspace = document.querySelector(".rotation-workspace");
  if (!workspace) return;
  const scroll = workspace.querySelector(".rotation-board")?.scrollLeft || 0;
  workspace.innerHTML = renderRotationWorkspace();
  workspace.querySelector(".rotation-board").scrollLeft = scroll;
  bindRotationWorkspace(workspace);
}

function wireDrawerButtons(root = document) {
  root.querySelectorAll("[data-open-drawer]").forEach(button => {
    button.onclick = () => {
      if (button.hasAttribute("data-hierarchy-drag") && performance.now() < ui.hierarchySuppressClickUntil) return;
      if (button.dataset.openDrawer === "profile") { ui.pendingPhotoFile = null; ui.pendingPhotoDataUrl = ""; }
      ui.drawer = { type: button.dataset.openDrawer, ...button.dataset };
      if (["rotation-detail", "rotation-delete"].includes(button.dataset.openDrawer)) ui.notice = "";
      render();
      if (button.dataset.openDrawer === "rotation-detail" && button.dataset.weekday !== undefined) {
        document.querySelector(`.pattern-slot:nth-child(${Number(button.dataset.weekday) + 1}) .pattern-chip.active`)?.focus();
      }
    };
  });
}

function bindRotationWorkspace(root = document) {
  wireDrawerButtons(root);
  root.querySelector("#rotation-edit-effective-start")?.addEventListener("change", event => {
    const previousDate = ui.rotationLeadEffectiveStart, previousEnd=ui.rotationEffectiveEnd,previousDrafts=structuredClone(ui.rotationDrafts);
    ui.rotationLeadEffectiveStart = event.target.value || todayIso;
    if(ui.rotationEffectiveEnd&&ui.rotationEffectiveEnd<ui.rotationLeadEffectiveStart)ui.rotationEffectiveEnd=ui.rotationLeadEffectiveStart;
    ui.rotationDrafts.forEach(r=>{if(!r.endOverride&&r.action!=="move")r.effectiveEnd=ui.rotationEffectiveEnd;});
    try { previewRotations(); }
    catch (error) { ui.rotationLeadEffectiveStart = previousDate;ui.rotationEffectiveEnd=previousEnd;ui.rotationDrafts=previousDrafts; notify(error.message, "error"); return; }
    persistRotationDrafts();
    refreshRotationWorkspace();
  });
  root.querySelector("#rotation-edit-effective-end")?.addEventListener("change",event=>{ui.rotationEffectiveEnd=event.target.value||null;if(ui.rotationEffectiveEnd&&ui.rotationEffectiveEnd<ui.rotationLeadEffectiveStart)ui.rotationEffectiveEnd=ui.rotationLeadEffectiveStart;ui.rotationDrafts.forEach(r=>{if(!r.endOverride&&r.action!=="move")r.effectiveEnd=ui.rotationEffectiveEnd;});persistRotationDrafts();refreshRotationWorkspace();});
  root.querySelector("#save-rotation-edit")?.addEventListener("click", saveRotationEditMode);
  root.querySelector("#discard-rotation-changes")?.addEventListener("click", () => {
    ui.rotationDrafts = ui.rotationDrafts.filter(item => item.departmentId !== ui.selectedDepartmentId);
    persistRotationDrafts(); render();
  });
  root.querySelectorAll("[data-copy-rotation]").forEach(button => button.addEventListener("click", () => {
    const profile = byId(state.profiles, button.dataset.copyRotation);
    const rotation = displayedRotation(profile?.id);
    if (!rotation || !canManageProfileDepartment(profile) || isRolePreviewActive()) return;
    ui.rotationClipboard = { name: profile.name, pattern: sanitizeRotationPattern(rotation.pattern) };
    refreshRotationWorkspace();
  }));
  root.querySelectorAll("[data-paste-rotation]").forEach(button => button.addEventListener("click", () => {
    const profile = byId(state.profiles, button.dataset.pasteRotation);
    if (!ui.rotationClipboard || !canManageProfileDepartment(profile) || isRolePreviewActive()) return;
    ui.drawer = { type: "rotation-detail", profileId: profile.id, patternDraft: [...ui.rotationClipboard.pattern], pastedFrom: ui.rotationClipboard.name, preserveLeads: true };
    ui.notice = ""; render(); stageRotationDrawer();
  }));
  root.querySelector("#paste-department-rotation")?.addEventListener("click", () => {
    if (!ui.rotationClipboard || !canManageDepartment(ui.selectedDepartmentId) || isRolePreviewActive()) return;
    ui.drawer = { type: "rotation-paste", departmentId: ui.selectedDepartmentId, patternDraft: [...ui.rotationClipboard.pattern], pastedFrom: ui.rotationClipboard.name, effectiveStart: ui.rotationLeadEffectiveStart };
    ui.notice = ""; render();
  });
  root.querySelectorAll("[data-assign-rotation-lead]").forEach(button => button.addEventListener("click", event => {
    event.stopPropagation();
    if (!canManageDepartment(ui.selectedDepartmentId) || isRolePreviewActive()) return;
    ui.drawer = { type: "rotation-detail", profileId: button.dataset.assignRotationLead };
    render();
    ui.drawer.leadDays[Number(button.dataset.weekday)] = true;
    stageRotationDrawer();
    ui.drawer = null; render();
  }));
}

function statusDrawer() {
  const status = byId(state.statuses, ui.drawer.statusId);
  const canEdit = canManageSystemSettings();
  return `
    <form id="status-form" class="drawer-form">
      <label>Label<input name="label" value="${status?.label || ""}" required ${canEdit ? "" : "disabled"}></label>
      <label>Key<input name="id" value="${status?.id || ""}" ${status || !canEdit ? "readonly" : ""} required></label>
      <label>Type<select name="kind" ${canEdit ? "" : "disabled"}>
        ${["working", "off", "leave"].map((kind) => `<option value="${kind}" ${status?.kind === kind ? "selected" : ""}>${kind}</option>`).join("")}
      </select></label>
      <button class="primary wide" ${canEdit ? "" : "disabled"}>${status ? "Save Status" : "Create Status"}</button>
    </form>
  `;
}

function closeDrawerWithMotion() {
  const drawer = document.querySelector(".drawer");
  const closingDrawer = ui.drawer;
  const finish = () => {
    if (ui.drawer !== closingDrawer) return;
    ui.pendingPhotoFile = null;
    ui.pendingPhotoDataUrl = "";
    if (closingDrawer?.replacement) ui.drawer = closingDrawer.returnDrawer || null;
    else ui.drawer = null;
    render();
    if (closingDrawer?.type === "profile") {
      const candidate=document.querySelector(`[data-open-drawer="profile"][data-profile-id="${closingDrawer.profileId}"]`)
        || document.querySelector(`.hierarchy-person[data-profile-id="${closingDrawer.profileId}"]`);
      candidate?.focus({preventScroll:true});
    }
  };
  if (!drawer || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    finish();
    return;
  }
  drawer.classList.add("closing");
  drawer.addEventListener("animationend", finish, { once: true });
  window.setTimeout(finish, 190);
}

function bindProfileModal() {
  const modal=document.querySelector(".profile-editor-modal");
  if(!modal)return;
  const form=modal.querySelector("#profile-form");
  const carry=form.elements.annualCarriedDays;
  let priorCarry=Number(carry.value);
  const updateEntitlement=()=>{ document.querySelector("#annual-entitlement").textContent=Number(form.elements.yearlyVacationDays.value)+Number(carry.value); };
  carry.addEventListener("input",()=>{
    if (!carry.validity.valid) return;
    const value=Number(carry.value);
    form.elements.remainingVacationDays.value=Number(form.elements.remainingVacationDays.value)+value-priorCarry;
    priorCarry=value;
    updateEntitlement();
  });
  form.elements.yearlyVacationDays.addEventListener("input",updateEntitlement);
  const placement=form.elements.scheduleGroupDepartmentId;
  const teamInputs=[...form.querySelectorAll('[name="departmentMembership"]')];
  if(placement) {
    const syncPlacement=()=>{
      const chosen=new Set(teamInputs.filter(input=>input.checked).map(input=>input.value));
      if(!chosen.has(placement.value)) placement.value="";
      for(const option of placement.options) option.disabled=option.hidden=Boolean(option.value&&!chosen.has(option.value));
      placement.disabled=chosen.size<2;
      placement.closest(".profile-schedule-placement").hidden=placement.disabled;
    };
    teamInputs.forEach(input=>input.addEventListener("change",syncPlacement));
    syncPlacement();
  }
  const updateTitle=()=>{
    if(!isAdmin() && dataStore.mode!=="demo")return;
    const data=new FormData(form);
    modal.querySelector("#profile-title-preview").textContent=derivedProfileTitle(state,{departmentIds:data.getAll("departmentMembership"),seniorityLevel:data.get("seniorityLevel")});
  };
  form.querySelectorAll('[name="departmentMembership"], [name="seniorityLevel"]').forEach(input=>input.addEventListener("change",updateTitle));
  modal.querySelector("#cancel-profile-edit")?.addEventListener("click",()=>{if(!isMutationPending())closeDrawerWithMotion();});
  modal.addEventListener("keydown",event=>{
    if(event.key==="Escape" && !isMutationPending()){event.preventDefault();event.stopPropagation();closeDrawerWithMotion();return;}
    if(event.key!=="Tab")return;
    const items=[...modal.querySelectorAll('button:not(:disabled),input:not(:disabled):not([type="hidden"]),select:not(:disabled),[tabindex="0"]')].filter(el=>el.getClientRects().length);
    if(!items.length){event.preventDefault();modal.focus();return;}
    if(event.shiftKey && (document.activeElement===items[0] || document.activeElement===modal)){event.preventDefault();items.at(-1).focus();}
    else if(!event.shiftKey && document.activeElement===items.at(-1)){event.preventDefault();items[0].focus();}
  });
  (modal.querySelector('[name="name"]:not(:disabled)') || modal.querySelector('select:not(:disabled)') || modal.querySelector("#close-drawer"))?.focus({preventScroll:true});
}

function bindEvents() {
  bindRotationRangeEvents();
  bindSpecialLeaveEvents();
  document.querySelector(".team-department-picker")?.addEventListener("toggle",event=>{ui.teamDepartmentsOpen=event.currentTarget.open;});
  bindProfileModal();
  bindAnalyticsEvents();
  const profileTabs = [...document.querySelectorAll('[data-my-profile-tab]')];
  const activateProfileTab = tab => {ui.myProfileTab=tab.dataset.myProfileTab;render();document.getElementById(`my-profile-${ui.myProfileTab}-tab`)?.focus({preventScroll:true});};
  profileTabs.forEach((tab,index)=>{tab.addEventListener('click',()=>activateProfileTab(tab));tab.addEventListener('keydown',event=>{if(['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();activateProfileTab(event.key==='Home'?profileTabs[0]:event.key==='End'?profileTabs.at(-1):profileTabs[(index+1)%profileTabs.length]);}});});
  document.querySelectorAll("[data-exit-role-preview]").forEach((button) => {
    button.addEventListener("click", exitRolePreview);
  });

  document.querySelector("#role-preview-form")?.addEventListener("submit", startRolePreview);
  document.querySelector("#role-preview-role")?.addEventListener("change", (event) => {
    ui.rolePreviewDraftRole = event.target.value;
    render();
    document.querySelector("#role-preview-role")?.focus();
  });
  document.querySelector("#role-preview-department")?.addEventListener("change", (event) => {
    ui.rolePreviewDraftDepartmentId = event.target.value;
    render();
    document.querySelector("#role-preview-department")?.focus();
  });
  const settingsTabs = [...document.querySelectorAll("[data-settings-tab]")];
  for (const [index, button] of settingsTabs.entries()) {
    const activate = (key) => {
      ui.settingsTab = key;
      render();
      document.querySelector(`[data-settings-tab="${key}"]`)?.focus();
    };
    button.addEventListener("click", () => activate(button.dataset.settingsTab));
    button.addEventListener("keydown", (event) => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const step = event.key === "ArrowLeft" ? -1 : 1;
      const next = event.key === "Home" ? settingsTabs[0] : event.key === "End" ? settingsTabs.at(-1)
        : settingsTabs[(index + step + settingsTabs.length) % settingsTabs.length];
      activate(next.dataset.settingsTab);
    });
  }

  document.querySelectorAll("[data-view]").forEach((button) => {
    button.addEventListener("click", () => {
      ui.activeView = button.dataset.view;
      if (ui.activeView !== "scheduler") ui.holidaySelection = null;
      ui.drawer = null;
      render();
    });
  });

  wireDrawerButtons();
  bindHolidaySelection();

  document.querySelectorAll("[data-open-profile-page]").forEach((button) => {
    button.addEventListener("click", () => {
      ui.profileViewId = button.dataset.openProfilePage;
      ui.activeView = "profile-page";
      ui.drawer = null;
      render();
    });
  });

  document.querySelector("#close-drawer")?.addEventListener("click", closeDrawerWithMotion);

  document.querySelector("#replacement-person-filter")?.addEventListener("change", (event) => {
    ui.lowDayPerson = event.target.value;
    render();
    document.querySelector("#replacement-person-filter")?.focus();
  });
  document.querySelector("#scheduler-sort")?.addEventListener("change", (event) => {
    ui.schedulerSort = event.target.value;
    renderWithScheduleScroll("#scheduler-sort");
  });
  document.querySelector("#toggle-day-off-type")?.addEventListener("click", (event) => {
    ui.hideDayOffTypes = !ui.hideDayOffTypes;
    event.currentTarget.setAttribute("aria-pressed", String(!ui.hideDayOffTypes));
    event.currentTarget.querySelector("svg").outerHTML=ui.hideDayOffTypes ? icons.eyeOff : icons.eye;
    document.querySelector(".scheduler-shell, .rotation-board")?.classList.toggle("hide-day-off-types", ui.hideDayOffTypes);
  });
  document.querySelector("#toggle-override-effects")?.addEventListener("click",(event)=>{
    ui.hideOverrideEffects=!ui.hideOverrideEffects;
    event.currentTarget.setAttribute("aria-pressed",String(!ui.hideOverrideEffects));
    event.currentTarget.querySelector("svg").outerHTML=ui.hideOverrideEffects ? icons.eyeOff : icons.eye;
    document.querySelector(".scheduler-shell").classList.toggle("hide-override-effects",ui.hideOverrideEffects);
  });

  document.querySelector("#department-select")?.addEventListener("change", (event) => {
    ui.selectedDepartmentId = event.target.value;
    ui.rotationLeadDraftPattern = null;
    ui.schedulerEditMode = false;
    ui.schedulerLeadDrafts = [];
    render();
  });

  bindRotationWorkspace();

  document.querySelector('#rotation-form input[name="effectiveStart"]')?.addEventListener("change", (event) => {
    ui.drawer.effectiveStart = event.target.value;
    ui.drawer.applyPrimary=true;
    const end=document.querySelector('#rotation-form input[name="effectiveEnd"]');
    if(end){end.min=event.target.value;if(end.value&&end.value<event.target.value){end.value=event.target.value;ui.drawer.endOverride=true;ui.drawer.effectiveEnd=end.value;}}
    document.querySelector(".rotation-date-source").textContent = "Personal override";
    stageRotationDrawer();
  });
  document.querySelector("#use-page-rotation-date")?.addEventListener("click", () => {
    ui.drawer.effectiveStart = null;ui.drawer.applyPrimary=true;
    const end=document.querySelector('#rotation-form input[name="effectiveEnd"]');if(end){end.min=ui.rotationLeadEffectiveStart;if(end.value&&end.value<ui.rotationLeadEffectiveStart){end.value=ui.rotationLeadEffectiveStart;ui.drawer.endOverride=true;ui.drawer.effectiveEnd=end.value;}}
    document.querySelector('#rotation-form input[name="effectiveStart"]').value = ui.rotationLeadEffectiveStart;
    document.querySelector(".rotation-date-source").textContent = "Page date";
    stageRotationDrawer();
  });
  document.querySelector("#rotation-done")?.addEventListener("click", closeDrawerWithMotion);
  document.querySelector("#discard-person-rotation")?.addEventListener("click", () => {
    ui.rotationDrafts = ui.rotationDrafts.filter(item => item.departmentId !== ui.selectedDepartmentId || item.profileId !== ui.drawer.profileId);
    persistRotationDrafts(); ui.drawer = null; render();
  });
  document.querySelectorAll("[data-correct-rotation-date]").forEach(button => button.addEventListener("click", () => {
    const source = byId(state.rotationVersions, button.dataset.correctRotationDate);
    if (!isAdmin() || isRolePreviewActive() || !source) return;
    ui.drawer = { type: "rotation-detail", profileId: source.profileId, rotationId: source.id,
      patternDraft: [...source.pattern], effectiveStart: source.effectiveStart, action: "move",
      sourceVersionId: source.id, sourceEffectiveStart: source.effectiveStart, sourcePattern: [...source.pattern], correcting: true };
    render();
    document.querySelector('#rotation-form input[name="effectiveStart"]')?.focus();
  }));
  document.querySelector("#rotation-paste-form")?.addEventListener("submit", pasteDepartmentRotation);
  document.querySelector("#confirm-delete-rotation")?.addEventListener("click", resetPersonRotation);
  document.querySelector("#replace-later-rotations")?.addEventListener("click", () => saveRotationEditMode("replace"));
  document.querySelector("#keep-later-rotations")?.addEventListener("click", () => saveRotationEditMode("keep"));
  document.querySelector("#review-rotation-edits")?.addEventListener("click", closeDrawerWithMotion);

  document.querySelector("#toggle-scheduler-edit")?.addEventListener("click", () => {
    ui.schedulerEditMode = true;
    ui.schedulerLeadDrafts = [];
    render();
  });

  document.querySelector("#cancel-scheduler-edit")?.addEventListener("click", () => {
    ui.schedulerEditMode = false;
    ui.schedulerLeadDrafts = [];
    if (ui.drawer?.type === "lead" && !ui.drawer.replacement) ui.drawer = null;
    render();
  });

  document.querySelector("#save-scheduler-edit")?.addEventListener("click", saveSchedulerLeadDrafts);


  document.querySelectorAll("[data-assign-schedule-lead]").forEach((button) => {
    button.addEventListener("click", (event) => {
      event.stopPropagation();
      const date = button.dataset.date;
      const profileId = button.dataset.assignScheduleLead;
      stageDailyLead(ui.selectedDepartmentId, date, profileId);
      renderWithScheduleScroll(`.date-head[data-date="${date}"]`);
    });
  });

  document.querySelector("#people-department-select")?.addEventListener("change", (event) => {
    ui.peopleDepartmentId = event.target.value;
    render();
  });

  document.querySelector("#team-department-select")?.addEventListener("change", (event) => {
    selectTeamDepartment(event.target.value);
  });

  document.querySelectorAll("[data-team-department]").forEach((button) => {
    button.addEventListener("click", () => {
      selectTeamDepartment(button.dataset.teamDepartment);
    });
  });
  document.querySelectorAll("[data-team-collapse]").forEach(button => button.addEventListener("click", () => {
    const id = button.dataset.teamCollapse;
    if (id === "all") ui.teamTreeCollapsed = !ui.teamTreeCollapsed;
    else if (ui.collapsedTeamDepartmentIds.includes(id)) ui.collapsedTeamDepartmentIds = ui.collapsedTeamDepartmentIds.filter(item => item !== id);
    else ui.collapsedTeamDepartmentIds.push(id);
    render();
    document.querySelector(`[data-team-collapse="${CSS.escape(id)}"]`)?.focus();
  }));
  document.querySelectorAll("[data-team-tab]").forEach(button => {
    const activate = tab => {
      if (ui.teamTab !== tab) { ui.teamTab = tab; ui.teamTabAnimate = true; render(); }
      document.querySelector(`[data-team-tab="${tab}"]`)?.focus();
    };
    button.addEventListener("click", () => activate(button.dataset.teamTab));
    button.addEventListener("keydown", event => {
      if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const tabs = [...document.querySelectorAll("[data-team-tab]")];
      const position = tabs.indexOf(button);
      const step = event.key === "ArrowRight" ? 1 : -1;
      const next = event.key === "Home" ? tabs[0] : event.key === "End" ? tabs.at(-1) : tabs[(position + step + tabs.length) % tabs.length];
      activate(next.dataset.teamTab);
    });
  });
  bindHierarchyEditing();

  document.querySelectorAll("[data-people-view]").forEach((button) => {
    button.addEventListener("click", () => {
      ui.peopleView = button.dataset.peopleView;
      render();
    });
  });

  document.querySelectorAll("[data-department-view]").forEach((button) => {
    button.addEventListener("click", () => {
      ui.departmentView = button.dataset.departmentView;
      render();
    });
  });

  document.querySelectorAll("[data-department-focus]").forEach((button) => {
    button.addEventListener("click", () => {
      ui.departmentFocusId = button.dataset.departmentFocus;
      render();
    });
  });

  document.querySelectorAll("[data-toggle-department-card]").forEach((button) => {
    button.addEventListener("click", () => {
      const departmentId = button.dataset.toggleDepartmentCard;
      const expanded = new Set(ui.expandedDepartmentIds);
      if (expanded.has(departmentId)) expanded.delete(departmentId);
      else expanded.add(departmentId);
      ui.expandedDepartmentIds = [...expanded];
      render();
    });
  });

  document.querySelectorAll("[data-hierarchy-select]").forEach((button) => {
    button.addEventListener("click", () => {
      ui.hierarchyDepartmentIds = button.dataset.hierarchySelect === "all" ? visibleDepartments().map((department) => department.id) : [];
      render();
    });
  });

  document.querySelectorAll("[data-hierarchy-department-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      const departmentId = button.dataset.hierarchyDepartmentFilter;
      const selected = new Set(ui.hierarchyDepartmentIds || []);
      if (selected.has(departmentId)) selected.delete(departmentId);
      else selected.add(departmentId);
      ui.hierarchyDepartmentIds = [...selected];
      render();
    });
  });


  document.querySelector("#schedule-start-date")?.addEventListener("change", (event) => {
    if (!event.target.value) return;
    ui.startDate = event.target.value;
    render();
  });

  document.querySelector("#zoom-in-range")?.addEventListener("click", () => {
    zoomScheduleRange(-1);
    render();
  });

  document.querySelector("#zoom-out-range")?.addEventListener("click", () => {
    zoomScheduleRange(1);
    render();
  });

  document.querySelector("#month-prev-range")?.addEventListener("click", () => {
    ui.startDate = addDays(ui.startDate, -ui.rangeDays);
    render();
  });

  document.querySelector("#month-next-range")?.addEventListener("click", () => {
    ui.startDate = addDays(ui.startDate, ui.rangeDays);
    render();
  });

  document.querySelector("#today-range")?.addEventListener("click", () => {
    ui.startDate = todayIso;
    render();
  });

  document.querySelector("#month-start-range")?.addEventListener("click", () => {
    ui.startDate = monthStart(ui.startDate);
    render();
  });

  document.querySelectorAll("[data-calendar-prev]").forEach((button) => {
    button.addEventListener("click", () => {
      ui.calendarMonth = addMonths(ui.calendarMonth, -1);
      render();
    });
  });

  document.querySelectorAll("[data-calendar-next]").forEach((button) => {
    button.addEventListener("click", () => {
      ui.calendarMonth = addMonths(ui.calendarMonth, 1);
      render();
    });
  });

  document.querySelectorAll("[data-calendar-today]").forEach((button) => {
    button.addEventListener("click", () => {
      ui.calendarMonth = todayIso.slice(0, 7);
      render();
    });
  });


  document.querySelectorAll("[data-request-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      ui.requestFilter = button.dataset.requestFilter;
      render();
    });
  });

  document.querySelectorAll("[data-activity-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      ui.activityType = button.dataset.activityFilter;
      render();
    });
  });

  document.querySelector("#activity-search")?.addEventListener("change", (event) => {
    ui.activitySearch = event.target.value;
    render();
  });

  document.querySelectorAll("[data-activity-target]").forEach((button) => {
    button.addEventListener("click", () => {
      const type = button.dataset.activityTarget;
      const id = button.dataset.activityId;
      if (type === "person") ui.drawer = { type: "person", profileId: id };
      if (type === "department-detail") ui.drawer = { type: "department-detail", departmentId: id };
      if (type === "request-detail") ui.drawer = { type: "request-detail", requestId: id };
      if (type === "rotation-detail") ui.drawer = { type: "rotation-detail", rotationId: id };
      render();
    });
  });

  document.querySelector("#user-switcher")?.addEventListener("change", (event) => {
    ui.specialTypeDraft="";
    invalidateAnalytics();
    ui.rotationClipboard = null;
    ui.rotationLeadDraftPattern = null;
    ui.rolePreview = null;
    ui.holidaySelection = null;
    noticeQueue.length = 0;
    state.currentUserId = event.target.value;
    ui.myProfileTab = "schedule";
    const firstDepartment = visibleDepartments()[0];
    ui.selectedDepartmentId = firstDepartment?.id || "";
    ui.peopleDepartmentId = "all";
    ui.departmentFocusId = firstDepartment?.id || "";
    ui.activeView = "scheduler";
    syncHierarchyDepartmentSelection();
    saveState();
    render();
  });

  document.querySelector("#reset-demo")?.addEventListener("click", resetDemo);
  document.querySelector("#sign-out")?.addEventListener("click", signOut);
  document.querySelector("#dismiss-notice")?.addEventListener("click", (event) => {
    if(event.currentTarget.dataset.dismissSuccess) return;
    ui.notice = "";
    document.querySelector(".app-notice")?.remove();
  });
  document.querySelectorAll("[data-dismiss-success]").forEach((button) =>
    button.addEventListener("click", () => dismissQueuedNotice(Number(button.dataset.dismissSuccess))));
  document.querySelector("#shift-form")?.addEventListener("submit", saveShiftOverride);
  document.querySelector("#scheduler-low-days")?.addEventListener("click", () => {
    ui.activeView = "team";
    ui.holidaySelection = null;
    ui.teamTab = "alerts";
    ui.peopleDepartmentId = ui.selectedDepartmentId || "all";
    ui.drawer = null;
    render();
  });
  document.querySelector("#low-day-work-form")?.addEventListener("submit", confirmWorkedDay);
  document.querySelector("#low-day-book-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const date = new FormData(event.currentTarget).get("date");
    if (date) void saveLowDayBooking(date);
  });
  document.querySelector("#cancel-low-day-booking")?.addEventListener("click", () => void saveLowDayBooking(null));
  bindLowDayCoverage();
  const holidayForm = document.querySelector("#public-holiday-form");
  holidayForm?.addEventListener("submit", (event) => void saveHoliday(event, false));
  holidayForm?.elements.scope.addEventListener("change", (event) => {
    document.querySelector("#holiday-teams").hidden = event.target.value !== "teams";
  });
  document.querySelector("#holiday-remove-form")?.addEventListener("submit", (event) => void saveHoliday(event, true));
  const eventForm = document.querySelector("#event-form");
  bindDateRange(eventForm, "startsOn", "endsOn");
  document.querySelector("#low-day-expiry-form")?.addEventListener("submit", saveLowDayExpiry);
  document.querySelector('#staffing-settings-department')?.addEventListener('change',e=>{ui.staffingDepartmentId=e.target.value;ui.staffingDraft=null;render();});
  document.querySelector('#staffing-settings-form')?.addEventListener('submit',saveStaffingThresholds);
  for(const toggle of document.querySelectorAll('.staffing-shift-toggle input'))toggle.addEventListener('change',()=>{const id=toggle.name.replace('-enabled','');for(const key of ['warning','danger'])toggle.form.elements[id+'-'+key].disabled=!toggle.checked;});
  const staffingRange=document.querySelector('#staffing-alert-range');
  if(staffingRange){staffingRange.elements.from.addEventListener('change',()=>{staffingRange.elements.through.min=staffingRange.elements.from.value;if(staffingRange.elements.through.value<staffingRange.elements.from.value)staffingRange.elements.through.value=staffingRange.elements.from.value;});staffingRange.addEventListener('submit',e=>{e.preventDefault();const from=staffingRange.elements.from.value,through=staffingRange.elements.through.value;if(through<from||dateDiff(from,through)>365){notify('Choose a staffing alert range of up to 366 days.','error');return;}ui.staffingFrom=from;ui.staffingThrough=through;render();});}

  document.querySelector("#clear-worked-day-form")?.addEventListener("submit", clearWorkedDay);
  eventForm?.addEventListener("submit", (event) => void saveEvent(event, false));
  eventForm?.elements.scope?.addEventListener("change", (event) => {
    document.querySelector("#event-teams").hidden = event.target.value === "all";
  });
  document.querySelector("#event-remove-form")?.addEventListener("submit", (event) => void saveEvent(event, true));
  document.querySelector("#clear-override")?.addEventListener("click", clearShiftOverride);
  document.querySelector("#unlink-profile")?.addEventListener("click", unlinkProfileAccount);
  document.querySelector("#delete-profile")?.addEventListener("click", deleteProfile);
  document.querySelector("#remove-department")?.addEventListener("click", removeProfileDepartment);
  document.querySelector("#profile-form")?.addEventListener("submit", saveProfile);
  document.querySelector("#onboarding-approval-form")?.addEventListener("submit", approveOnboardingProfile);
  bindPhotoUploader();
  document.querySelector("#request-form")?.addEventListener("submit", saveVacationRequest);
  bindLeadGrid();
  document.querySelector("#day-bulk-form")?.addEventListener("submit", saveDayBulkOverrides);
  bindDayEditorPreview();
  document.querySelector("#department-form")?.addEventListener("submit", saveDepartment);
  document.querySelector("#delete-department")?.addEventListener("click", deleteDepartment);
  document.querySelector("#department-member-form")?.addEventListener("submit", assignDepartmentMembers);
  document.querySelector("#rotation-form")?.addEventListener("submit", saveRotation);
  document.querySelector("#lead-rotation-form")?.addEventListener("submit", saveLeadRotation);
  document.querySelector("#status-form")?.addEventListener("submit", saveStatus);

  document.querySelector("#save-rotation-preset")?.addEventListener("click", () => {
    if (blockRolePreviewMutation()) return;
    const form = document.querySelector("#rotation-form");
    const name = form?.querySelector('input[name="presetName"]')?.value.trim();
    if (!name) {
      notify("Name the preset before saving it.");
      return;
    }
    const pattern = sanitizeRotationPattern(new FormData(form).getAll("patternItem").map((item) => item.trim()).filter(Boolean));
    const existing = rotationPresets.find((preset) => preset.label.toLowerCase() === name.toLowerCase());
    if (existing) {
      existing.pattern = pattern;
      existing.label = name;
    } else {
      rotationPresets.push({ id: makeId("rps"), label: name, pattern });
    }
    saveRotationPresets();
    ui.drawer.patternDraft = pattern;
    notify(`Saved rotation preset: ${name}`);
  });

  document.querySelectorAll("[data-rotation-preset]").forEach((button) => {
    button.addEventListener("click", () => {
      const preset = rotationPresets.find((item) => item.id === button.dataset.rotationPreset);
      if (!preset) return;
      ui.drawer.patternDraft = sanitizeRotationPattern(preset.pattern);
      updateRotationDrawerPattern(ui.drawer.patternDraft);
    });
  });

  document.querySelectorAll("[data-delete-rotation-preset]").forEach((button) => {
    button.addEventListener("click", () => {
      if (blockRolePreviewMutation()) return;
      rotationPresets = rotationPresets.filter((preset) => preset.id !== button.dataset.deleteRotationPreset);
      saveRotationPresets();
      render();
    });
  });

  document.querySelectorAll("[data-pattern-day]").forEach((button) => {
    button.addEventListener("click", () => {
      const pattern = sanitizeRotationPattern(ui.drawer.patternDraft || byId(state.rotationVersions, ui.drawer.rotationId)?.pattern || latestRotationForProfile(ui.drawer.profileId)?.pattern);
      const day = Number(button.dataset.patternDay);
      const isLead = button.dataset.patternStatus === "lead";
      ui.drawer.preserveLeads = false;
      ui.drawer.leadDays[day] = isLead;
      pattern[day] = isLead
        ? ["morning", "midday", "night"].includes(pattern[day]) ? pattern[day] : "morning"
        : button.dataset.patternStatus;
      ui.drawer.patternDraft = pattern;
      updateRotationDrawerPattern(pattern);
    });
  });

  document.querySelectorAll("[data-approve-request]").forEach((button) => button.addEventListener("click", () => decideRequest(button.dataset.approveRequest, "approved")));
  document.querySelectorAll("[data-reject-request]").forEach((button) => button.addEventListener("click", () => decideRequest(button.dataset.rejectRequest, "rejected")));

  document.querySelectorAll("[data-select-department]").forEach((button) => {
    button.addEventListener("click", () => {
      ui.selectedDepartmentId = button.dataset.selectDepartment;
      ui.activeView = "scheduler";
      render();
    });
  });

  document.querySelectorAll("[data-go-department]").forEach((button) => {
    button.addEventListener("click", () => {
      ui.selectedDepartmentId = button.dataset.goDepartment;
      ui.activeView = "scheduler";
      ui.drawer = null;
      render();
    });
  });

  document.querySelectorAll("[data-go-rotations]").forEach((button) => {
    button.addEventListener("click", () => {
      ui.selectedDepartmentId = button.dataset.goRotations;
      ui.activeView = "rotations";
      ui.drawer = null;
      render();
    });
  });

  document.querySelectorAll("[data-open-scheduler-date]").forEach((button) => {
    button.addEventListener("click", () => {
      ui.selectedDepartmentId = button.dataset.departmentId;
      ui.startDate = button.dataset.openSchedulerDate;
      ui.activeView = "scheduler";
      ui.drawer = null;
      render();
    });
  });

  document.querySelectorAll("[data-create-member]").forEach((button) => {
    button.addEventListener("click", () => {
      ui.drawer = {
        type: "department-member",
        departmentId: button.dataset.createMember,
        memberMode: isLead() ? "existing" : ""
      };
      render();
    });
  });

  document.querySelectorAll("[data-member-mode]").forEach((button) => {
    button.addEventListener("click", () => {
      if (button.dataset.memberMode === "new") {
        ui.drawer = { type: "profile", departmentId: button.dataset.departmentId };
      } else {
        ui.drawer = { type: "department-member", departmentId: button.dataset.departmentId, memberMode: button.dataset.memberMode === "choice" ? "" : button.dataset.memberMode };
      }
      render();
    });
  });

  applyMutationPendingUi();
}

function applyMutationPendingUi() {
  if (!isMutationPending()) return;
  document.querySelectorAll("button, input, select, textarea").forEach((control) => {
    if (control.id === "dismiss-notice") return;
    control.disabled = true;
  });
}

function bindPhotoUploader() {
  const dropzone = document.querySelector("#photo-dropzone");
  const input = document.querySelector("#photo-input");
  if (!dropzone || !input || input.disabled) return;

  dropzone.addEventListener("click", (event) => {
    if (event.target !== input) input.click();
  });
  input.addEventListener("change", () => handlePhotoFile(input.files?.[0]));

  ["dragenter", "dragover"].forEach((eventName) => {
    dropzone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropzone.classList.add("dragging");
    });
  });
  ["dragleave", "drop"].forEach((eventName) => {
    dropzone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropzone.classList.remove("dragging");
    });
  });
  dropzone.addEventListener("drop", (event) => handlePhotoFile(event.dataTransfer?.files?.[0]));
}

function handlePhotoFile(file) {
  const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
  if (!file || !allowedTypes.includes(file.type)) {
    notify("Choose a JPG, PNG, WebP, or GIF image.");
    return;
  }
  if (file.size > 750000) {
    notify("Please choose an image under 750 KB for now.");
    return;
  }
  const reader = new FileReader();
  reader.addEventListener("load", () => {
    const dataUrl = reader.result;
    const preview = document.querySelector("#photo-preview");
    ui.pendingPhotoFile = file;
    ui.pendingPhotoDataUrl = dataUrl;
    if (preview) preview.innerHTML = `<img src="${dataUrl}" alt="">`;
  });
  reader.readAsDataURL(file);
}

function bindOnboardingPhotoUploader() {
  const dropzone = document.querySelector("#onboarding-photo-dropzone");
  const input = document.querySelector("#onboarding-photo-input");
  if (!dropzone || !input) return;

  dropzone.addEventListener("click", (event) => {
    if (event.target !== input) input.click();
  });
  input.addEventListener("change", () => handleOnboardingPhotoFile(input.files?.[0]));
  ["dragenter", "dragover"].forEach((eventName) => {
    dropzone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropzone.classList.add("dragging");
    });
  });
  ["dragleave", "drop"].forEach((eventName) => {
    dropzone.addEventListener(eventName, (event) => {
      event.preventDefault();
      dropzone.classList.remove("dragging");
    });
  });
  dropzone.addEventListener("drop", (event) => handleOnboardingPhotoFile(event.dataTransfer?.files?.[0]));
}

function handleOnboardingPhotoFile(file) {
  const allowedTypes = ["image/jpeg", "image/png", "image/webp", "image/gif"];
  if (!file || !allowedTypes.includes(file.type)) {
    notify("Choose a JPG, PNG, WebP, or GIF image.");
    return;
  }
  if (file.size > 750000) {
    notify("Please choose an image under 750 KB for now.");
    return;
  }
  const reader = new FileReader();
  reader.addEventListener("load", () => {
    ui.pendingOnboardingPhotoFile = file;
    ui.pendingOnboardingPhotoDataUrl = reader.result;
    const preview = document.querySelector("#onboarding-photo-preview");
    if (preview) preview.innerHTML = `<img src="${reader.result}" alt="">`;
  });
  reader.readAsDataURL(file);
}

function bindAuthEvents() {
  document.querySelectorAll("[data-password-visibility]").forEach((toggle) => {
    toggle.addEventListener("change", () => {
      const inputType = toggle.checked ? "text" : "password";
      toggle.closest("form")?.querySelectorAll("[data-password-field]").forEach((input) => {
        input.type = inputType;
      });
    });
  });

  document.querySelector("#forgot-password")?.addEventListener("click", () => {
    ui.authMode = "forgot-password";
    ui.error = "";
    ui.notice = "";
    render();
  });

  document.querySelector("#google-sign-in")?.addEventListener("click", () => {
    ui.error = "";
    ui.notice = "Opening Google sign-in...";
    ui.noticeKind = "info";
    ui.mutation = { key: "google-auth", status: "pending", message: ui.notice };
    render();
    dataStore.signInWithGoogle(authRedirectUrl());
  });

  document.querySelector("#continue-to-sign-in")?.addEventListener("click", () => {
    ui.authMode = "sign-in";
    ui.error = "";
    ui.notice = "";
    render();
  });

  document.querySelector("#back-to-sign-in")?.addEventListener("click", () => {
    ui.authMode = "sign-in";
    ui.error = "";
    ui.notice = "";
    render();
  });

  document.querySelector("#cancel-password-recovery")?.addEventListener("click", async () => {
    await dataStore.cancelPasswordRecovery();
    ui.authMode = "sign-in";
    ui.error = "";
    ui.notice = "";
    render();
  });

  document.querySelector("#password-recovery-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = new FormData(event.currentTarget).get("email");
    ui.error = "";
    ui.notice = "";
    const result = await runMutation("password-recovery", {
      pending: "Sending recovery link...",
      success: "If an account exists for that email, a recovery link is on its way.",
      failure: "The recovery request could not be sent."
    }, () => dataStore.requestPasswordReset(email, passwordRecoveryRedirectUrl()));
    if (!result.ok) {
      ui.error = result.error?.message || "The recovery request could not be sent.";
      ui.notice = "";
      render();
    }
  });

  document.querySelector("#password-reset-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") || "");
    const confirmation = String(form.get("confirmPassword") || "");
    ui.error = "";
    ui.notice = "";
    if (password !== confirmation) {
      ui.error = "The passwords do not match.";
      render();
      return;
    }
    const result = await runMutation("password-update", {
      pending: "Updating password...",
      success: "Password updated. Sign in with your new password.",
      failure: "The password could not be updated."
    }, async () => {
      await dataStore.completePasswordRecovery(password);
      ui.authMode = "sign-in";
    });
    if (!result.ok) {
      ui.error = result.error?.message || "The password could not be updated.";
      ui.notice = "";
      render();
    }
  });

  document.querySelector("#auth-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const submitter = event.submitter;
    const form = new FormData(event.currentTarget);
    const intent = submitter?.value === "sign-up" ? "sign-up" : "sign-in";
    const email = form.get("email");
    const password = form.get("password");
    ui.error = "";
    ui.notice = "";
    let signupNeedsConfirmation = false;
    const result = await runMutation("auth", {
      pending: intent === "sign-up" ? "Creating account..." : "Signing in...",
      success: intent === "sign-up" ? "Account is ready." : "Signed in.",
      failure: "Unable to authenticate."
    }, async () => {
      if (intent === "sign-up") {
        if (!appConfig.allowSignup) throw new Error("Account creation is disabled. Ask an Admin for an invitation.");
        await dataStore.signUp(email, password);
        if (!dataStore.session) {
          signupNeedsConfirmation = true;
          return;
        }
      } else {
        await dataStore.signIn(email, password);
      }
      ui.pendingSignupEmail = "";
      await reloadState();
      if (ui.error) throw new Error(ui.error);
    });
    if (result.ok && signupNeedsConfirmation) {
      ui.pendingSignupEmail = String(email || "").trim();
      ui.authMode = "signup-confirmation";
      ui.notice = "";
      ui.noticeKind = "success";
      render();
    }
    if (!result.ok) {
      ui.error = result.error?.message || "Unable to authenticate.";
      ui.notice = "";
      render();
    }
  });
}

async function signOut() {
  ui.specialTypeDraft="";
  invalidateAnalytics();
  ui.holidaySelection = null;
  noticeQueue.length = 0;
  await runMutation("sign-out", {
    pending: "Signing out...",
    success: "Signed out.",
    failure: "Unable to sign out."
  }, async () => {
    sessionStorage.removeItem(rotationDraftKey());
    ui.rotationDrafts = [];
    ui.rotationDraftsOwner = null;
    await dataStore.signOut();
    ui.rotationClipboard = null;
    ui.rotationLeadDraftPattern = null;
    ui.pendingOnboardingPhotoFile = null;
    ui.pendingOnboardingPhotoDataUrl = "";
    ui.pendingSignupEmail = "";
    ui.authMode = "sign-in";
    await reloadState();
  });
}

function applyLowDayResult({ credit, override, previousDate, restoredOverride }) {
  state.lowDayCredits = [...state.lowDayCredits.filter((item) => item.id !== credit.id), credit];
  state.scheduleOverrides = state.scheduleOverrides.filter((item) =>
    item.profileId !== credit.profileId || (item.date !== previousDate && item.date !== override?.date));
  if (restoredOverride) state.scheduleOverrides.push(restoredOverride);
  if (override) state.scheduleOverrides.push(override);
}

function applyAnnualBalanceResult(profile, result) {
  if (!result) return;
  const { request, balance } = result;
  state.vacationRequests = state.vacationRequests.map((item) => item.id === request.id ? request : item);
  const previous=state.annualBalances?.find(item=>item.profileId===balance.profileId && item.year===balance.year);
  const delta=balance.remaining-(previous?.remaining ?? balance.remaining);
  state.annualBalances = (state.annualBalances || []).filter((item) =>
    item.profileId !== balance.profileId || item.year !== balance.year);
  state.annualBalances.push(balance);
  propagateDemoAnnualCarry(state,profile,balance.year,delta);
}

async function confirmWorkedDay(event) {
  event.preventDefault();
  const profile = byId(state.profiles, ui.drawer.profileId);
  const date = ui.drawer.date;
  if (!canOverrideDayOff(profile, date)) return;
  const form = new FormData(event.currentTarget);
  const input = { profileId: profile.id, date, statusId: form.get("statusId"), note: String(form.get("note") || "").trim() };
  const leadAssignments = input.statusId === "ground" ? assignedLeadDatesForProfile(profile.id, [date]) : [];
  Object.assign(ui.drawer, { workStatus: input.statusId, workNote: input.note });
  await runMutation("low-day-confirm", {
    pending: "Confirming the worked shift…", success: (dueDate) => dueDate ? `Work confirmed. Take the replacement by ${dueDate}.` : "Worked shift saved. Holiday entitlement returned.",
    failure: "The worked shift could not be confirmed."
  }, async () => {
    if(dataStore.mode==='demo'&&timeOffUI?.enabled()&&state.timeOff.grants.some(g=>g.profileId===profile.id&&g.assignedDate===date)){
      applyDemoTimeOff(state,'work',input,{role:effectiveRole(),profileId:currentProfile()?.id,managedIds:state.profiles.filter(canManageProfileDepartment).map(p=>p.id),today:todayIso});
      audit('time_off.holiday_worked','profile',profile.id,`Worked ${date}; holiday entitlement returned.`);await saveState();ui.drawer=null;openLeadReplacement(leadAssignments);return null;
    }
    const result = dataStore.mode === "demo" ? confirmDemoLowDay(state, input) : await dataStore.confirmLowDay(input);
    if(result.workflowChanged){await reloadState({preserveDepartment:true,background:true});ui.drawer=null;openLeadReplacement(leadAssignments);return result.credit?.dueDate;}
    applyLowDayResult(result);
    applyAnnualBalanceResult(profile, result.refund);
    if(dataStore.mode==='demo'&&timeOffUI?.enabled())for(const r of state.timeOff.requests.filter(r=>r.profileId===profile.id))for(const d of r.days)if(d.date===date&&d.source==='annual'&&d.status==='approved')d.status='worked';
    if (dataStore.mode === "demo") audit("low_day.earned", "profile", profile.id, `Worked ${date} · use by ${result.credit.dueDate}`);
    await saveState();
    openLeadReplacement(leadAssignments);
    return result.credit.dueDate;
  });
}

function enterHolidaySelection(batchId) {
  if (!canManageSystemSettings() || !state.holidaySelectionEnabled || isMutationPending()) return;
  if (ui.schedulerEditMode) {
    notify("Save or cancel daily Lead edits before entering Public Holiday mode.", "warning");
    return;
  }
  const rows = batchId ? holidayBatches().get(batchId) : [];
  if (!rows) return;
  const startDate = rows[0]?.date || ui.startDate;
  const entitlement = state.holidayEntitlements?.find((entry) => entry.batchId === batchId);
  const selectedPeople = new Set(rows.flatMap((row) => row.profileIds));
  const selectedTeams = new Set(state.profiles.filter((profile) => selectedPeople.has(profile.id))
    .flatMap((profile) => profileTeamIds(state, profile)));
  const profiles = batchId
    ? visibleProfiles().filter((profile) => selectedPeople.has(profile.id)
      || profileTeamIds(state, profile).some((id) => selectedTeams.has(id)))
    : schedulerProfiles();
  ui.holidaySelection = {
    batchId, name: rows[0]?.name || "", startDate, endDate: rows.at(-1)?.date || startDate,
    days: entitlement?.days, expiryDays: entitlement?.expiryDays,
    eligibleCountries: entitlement?.eligibleCountries || rows[0]?.eligibleCountries || countries.map(([id])=>id),
    profileIds: new Set(entitlement?.profileIds || (batchId ? profiles.map((profile) => profile.id) : [])),
    cells: new Set(rows.flatMap((holiday) => holiday.profileIds.map((id) => `${holiday.date}/${id}`)))
  };
  if (batchId) ui.startDate = startDate;
  ui.schedulerEditMode = false;
  ui.schedulerLeadDrafts = [];
  ui.drawer = null;
  render();
  document.querySelector("#holiday-date-range input")?.focus({ preventScroll: true });
}

function renderWithScheduleScroll(focusSelector) {
  const left = document.querySelector(".scheduler-shell")?.scrollLeft || 0;
  render();
  const shell = document.querySelector(".scheduler-shell");
  if (shell) shell.scrollLeft = left;
  document.querySelector(focusSelector)?.focus({ preventScroll: true });
}

function bindDateRange(form, startName, endName, onChange) {
  if (!form) return;
  const start = form.elements[startName];
  const end = form.elements[endName];
  const sync = () => {
    end.min = start.value;
    if (start.value && end.value < start.value) end.value = start.value;
    onChange?.(start.value, end.value);
  };
  for (const input of [start, end]) {
    input.addEventListener("input", sync);
    input.addEventListener("change", sync);
  }
  sync();
}

function bindHolidaySelection() {
  document.querySelector("#enter-public-holiday")?.addEventListener("click", () => enterHolidaySelection());
  document.querySelector("#new-holiday-selection")?.addEventListener("click", () => enterHolidaySelection());
  document.querySelectorAll("[data-edit-holiday-batch]").forEach((button) =>
    button.addEventListener("click", () => enterHolidaySelection(button.dataset.editHolidayBatch)));
  document.querySelector("#cancel-holiday-selection")?.addEventListener("click", () => {
    if (isMutationPending()) return;
    ui.holidaySelection = null;
    ui.drawer = null;
    render();
    document.querySelector("#enter-public-holiday")?.focus();
  });
  document.querySelector("#save-holiday-selection-form")?.addEventListener("submit", (event) => void saveHolidaySelection(event, false));
  document.querySelector("#remove-holiday-selection-form")?.addEventListener("submit", (event) => void saveHolidaySelection(event, true));
  const selection = ui.holidaySelection;
  if (!selection) return;
  const people = schedulerProfiles().filter(profile=>countryEligible(profile,selection.eligibleCountries));
  document.querySelectorAll('[name="holidayCountry"]').forEach(input=>input.addEventListener("change",()=>{
    const fieldset=input.closest("fieldset");
    selection.eligibleCountries=[...fieldset.querySelectorAll("input:checked")].map(item=>item.value);
    selection.cells=new Set([...selection.cells].filter(key=>countryEligible(byId(state.profiles,key.split("/")[1]),selection.eligibleCountries)));
    selection.profileIds=new Set([...selection.profileIds,...schedulerProfiles().map(p=>p.id)].filter(id=>countryEligible(byId(state.profiles,id),selection.eligibleCountries)));
    if(ui.drawer?.type === "holiday-selection" && !selection.cells.size) ui.drawer=null;
    renderWithScheduleScroll('[name="holidayCountry"]');
  }));
  const review = document.querySelector("#save-holiday-selection-form");
  review?.elements.name.addEventListener("input", (event) => { selection.name = event.target.value; });
  review?.elements.days?.addEventListener("input", (event) => {
    if (!event.target.validity.valid) return;
    selection.days = event.target.valueAsNumber;
    document.querySelector("#holiday-allocation-preview").innerHTML = renderHolidayAllocation(selection, selection.days);
  });
  const range = document.querySelector("#holiday-date-range");
  bindDateRange(range, "startDate", "endDate", (startDate, endDate) => Object.assign(selection, { startDate, endDate }));
  range?.addEventListener("submit", (event) => {
    event.preventDefault();
    const { startDate, endDate } = selection;
    const days = dateDiffLogic(startDate, endDate) + 1;
    if (!startDate || !endDate || days < 1 || days * people.length > 10000) {
      notify("Choose a valid range with at most 10,000 person-days.", "error");
      return;
    }
    for (const date of datesBetween(startDate, endDate)) {
      for (const profile of people) selection.cells.add(`${date}/${profile.id}`);
    }
    people.forEach(({ id }) => selection.profileIds.add(id));
    renderWithScheduleScroll("#holiday-date-range button");
  });
  document.querySelectorAll("[data-holiday-date], [data-holiday-cell]").forEach((button) =>
    button.addEventListener("click", () => {
      const { date, profileId } = button.dataset;
      if(profileId && !people.some(p=>p.id===profileId)) return;
      const keys = profileId ? [`${date}/${profileId}`] : people.map((profile) => `${date}/${profile.id}`);
      const remove = keys.every((key) => selection.cells.has(key));
      if (!remove) people.forEach(({ id }) => selection.profileIds.add(id));
      for (const key of keys) {
        if (remove) selection.cells.delete(key);
        else selection.cells.add(key);
      }
      renderWithScheduleScroll(profileId
        ? `[data-holiday-cell][data-date="${date}"][data-profile-id="${profileId}"]`
        : `[data-holiday-date][data-date="${date}"]`);
    }));
}

async function saveHolidaySelection(event, remove) {
  event.preventDefault();
  if (!canManageSystemSettings() || !state.holidaySelectionEnabled) return;
  const selection = ui.holidaySelection;
  if (!remove && !selection) return;
  const batchId = remove ? ui.drawer.batchId : selection?.batchId;
  const form = new FormData(event.currentTarget);
  const name = remove ? holidayBatches().get(batchId)?.[0]?.name || "" : String(form.get("name") || "").trim();
  const cells = remove ? [] : selectedHolidayCells(selection);
  if (!remove && (!name || !cells.length || cells.length > 10000)) {
    notify("Enter a holiday name and select between 1 and 10,000 shifts.", "error");
    return;
  }
  const days = !remove && state.holidayEntitlementsEnabled ? Number(form.get("days")) : null;
  if (days !== null && (!Number.isInteger(days) || days < 1 || days > 365)) {
    notify("Choose between 1 and 365 holiday days per person.", "error");
    return;
  }
  if (!remove) Object.assign(selection, { name, days });
  const leadAssignments = cells.flatMap(({ profileId, date }) => assignedLeadDatesForProfile(profileId, [date]));
  await runMutation("holiday-save", {
    pending: "Updating public holidays…", success: remove ? "Public holiday removed." : "Public holiday saved.",
    failure: "The public holiday could not be updated."
  }, async () => {
    const payload = { batchId, name, cells, days, profileIds: [...(selection?.profileIds || [])], eligibleCountries:selection?.eligibleCountries };
    if (dataStore.mode === "demo") {
      const result = saveDemoHolidaySelection(state, payload, remove);
      state.publicHolidays = result.holidays;
      state.holidayEntitlements = result.entitlements;
      state.lowDayCredits = result.credits;
      audit(remove ? "holiday.deleted" : "holiday.saved", "public_holiday", result.batchId, name);
    } else {
      Object.assign(state, await dataStore.saveHolidaySelection(payload, remove));
    }
    if (!remove || selection?.batchId === batchId) ui.holidaySelection = null;
    await saveState();
    openLeadReplacement(leadAssignments, remove ? { type: "holidays" } : null);
  });
}

async function saveStaffingThresholds(event){
 event.preventDefault();if(!isAdmin()||isRolePreviewActive()||isMutationPending()||!state.staffing?.enabled)return;
 const form=event.currentTarget,departmentId=form.dataset.departmentId;
 ui.staffingDraft={departmentId,rules:staffingShifts.map(([statusId])=>({statusId,enabled:form.elements[statusId+'-enabled'].checked,warningBelow:form.elements[statusId+'-warning'].value,dangerAtOrBelow:form.elements[statusId+'-danger'].value}))};
 let rules;try{rules=validateStaffingRules(ui.staffingDraft.rules);}catch(error){notify(error.message,'error');return;}
 await runMutation('staffing-settings',{pending:'Saving thresholds…',success:'Department shift thresholds saved.',failure:'Thresholds could not be saved.'},async()=>{
  if(dataStore.mode==='demo'){state.staffing.rules=state.staffing.rules.filter(r=>r.departmentId!==departmentId).concat(rules.map(r=>({...r,departmentId})));audit('staffing.thresholds_updated','department',departmentId,'Department shift thresholds updated');await saveState();}
  else state.staffing=await dataStore.saveStaffingRules(departmentId,rules);
  ui.staffingDepartmentId=departmentId;ui.staffingDraft=null;render();
 });
}

async function saveLowDayExpiry(event) {
  event.preventDefault();
  if (!canManageSystemSettings() || !state.holidayEntitlementsEnabled || isMutationPending()) return;
  const days = Number(new FormData(event.currentTarget).get("days"));
  if (!Number.isInteger(days) || days < 1 || days > 365) return;
  ui.lowDayExpiryDraft = days;
  await runMutation("low-day-expiry", {
    pending: "Saving Low Days expiry…", success: "Low Days expiry saved.", failure: "The expiry could not be saved."
  }, async () => {
    state.lowDayExpiryDays = dataStore.mode === "demo" ? days : await dataStore.saveLowDayExpiry(days);
    ui.lowDayExpiryDraft = null;
    await saveState();
  });
}

function bindLowDayCoverage() {
  const picker = document.querySelector("#low-day-book-form input[name=date]");
  const output = document.querySelector("#low-day-coverage");
  if (!picker || !output) return;
  const credit = byId(state.lowDayCredits, ui.drawer.creditId);
  const profile = byId(state.profiles, credit?.profileId);
  const update = () => {
    const date = picker.value;
    if (!date) { output.textContent = ""; return; }
    if (date === credit.replacementDate) { output.textContent = "This date is already booked."; return; }
    const teams = profileTeamIds(state, profile).filter(canManageDepartment);
    const changes = teams.map((id) => {
      const people = visibleProfiles().filter((person) => profileDepartmentIds(person).includes(id));
      const before = coverageForDate(people, date).available;
      const team = byId(state.departments, id);
      return `${team?.name || "Team"} coverage: ${before} → ${Math.max(0, before - 1)}`;
    });
    if (assignedLeadDatesForProfile(profile.id, [date]).some((item) => teams.includes(item.departmentId))) {
      changes.push("Review the lead assignment for this date.");
    }
    output.textContent = changes.join(" · ");
  };
  picker.addEventListener("change", update);
  document.querySelectorAll("[data-low-day-date]:not(:disabled)").forEach(button=>button.addEventListener("click",()=>{
    if(isMutationPending()) return;
    picker.value=button.dataset.lowDayDate;
    ui.drawer.bookingDate=picker.value;
    document.querySelectorAll("[data-low-day-date]").forEach(day=>{
      const selected=day===button;
      day.classList.toggle("selected",selected);
      day.setAttribute("aria-pressed",String(selected));
    });
    document.querySelector("#low-day-selected").textContent=`Selected: ${parseDate(picker.value).toLocaleDateString("en-GB",{weekday:"long",day:"numeric",month:"long",year:"numeric"})}`;
    document.querySelector("#save-low-day-booking").disabled=false;
    update();
  }));
  document.querySelectorAll("[data-low-day-month]").forEach(button=>button.addEventListener("click",()=>{
    if(isMutationPending()) return;
    const direction=button.getAttribute("aria-label");
    ui.drawer.bookingMonth=button.dataset.lowDayMonth;
    render();
    document.querySelector(`.replacement-calendar button[aria-label="${direction}"]:not(:disabled)`)?.focus();
  }));
  update();
}

async function saveLowDayBooking(date) {
  const credit = byId(state.lowDayCredits, ui.drawer.creditId);
  if (!credit || !canManageLowDay(byId(state.profiles, credit.profileId))) return;
  if(date && !availableReplacementDates(state,credit).includes(date)) {
    notify("Choose an eligible working day after the worked date and by the deadline.","error");
    return;
  }
  const leadAssignments = date ? assignedLeadDatesForProfile(credit.profileId, [date]) : [];
  ui.drawer.bookingDate = date;
  await runMutation("low-day-book", {
    pending: "Updating the replacement day…",
    success: date ? "Replacement day booked." : "Booking cancelled. The previous schedule is restored.",
    failure: "The replacement day could not be updated."
  }, async () => {
    const result = dataStore.mode === "demo" ? bookDemoLowDay(state, credit.id, date) : await dataStore.bookLowDay(credit.id, date);
    applyLowDayResult(result);
    if (dataStore.mode === "demo") audit(date ? "low_day.booked" : "low_day.booking_cancelled", "profile", credit.profileId, date || credit.replacementDate);
    await saveState();
    openLeadReplacement(leadAssignments);
  });
}

async function saveHoliday(event, remove) {
  event.preventDefault();
  if (!state.lowDaysEnabled || !canManageSystemSettings()) return;
  const form = new FormData(event.currentTarget);
  const organizationWide = form.get("scope") !== "teams";
  const holiday = {
    id: ui.drawer.holidayId, eligibleCountries:form.getAll("eligibleCountry"), name: String(form.get("name") || "").trim(), date: form.get("date"),
    dayOff: form.get("treatment") === "off", organizationWide,
    departmentIds: organizationWide ? [] : form.getAll("team")
  };
  if (!remove && (!holiday.name || !holiday.date || (!organizationWide && !holiday.departmentIds.length))) {
    notify("Enter a name and date, and select at least one affected team.", "error");
    return;
  }
  if (!remove) ui.drawer.holidayDraft = holiday;
  await runMutation("holiday-save", {
    pending: "Updating public holidays…", success: remove ? "Public holiday removed." : "Public holiday saved.",
    failure: "The public holiday could not be updated."
  }, async () => {
    if (dataStore.mode === "demo") {
      state.publicHolidays = saveDemoHoliday(state, holiday, remove);
      audit(remove ? "holiday.deleted" : "holiday.saved", "public_holiday", holiday.id || holiday.date, holiday.name || "Holiday removed");
    } else {
      Object.assign(state, await dataStore.savePublicHoliday(holiday, remove));
    }
    await saveState();
    ui.drawer = null;
  });
}

async function saveEvent(event, remove) {
  event.preventDefault();
  const saved = byId(state.scheduleEvents, ui.drawer.eventId);
  if (!canEditScheduleEvent(saved) || (ui.drawer.eventId && !saved) || (remove && !saved)) return;
  const form = new FormData(event.currentTarget);
  const organizationWide = isAdmin() && form.get("scope") === "all";
  const item = remove ? saved : {
    id: saved?.id, title: String(form.get("title") || "").trim(),
    startsOn: form.get("startsOn"), endsOn: form.get("endsOn"),
    departmentIds: organizationWide ? [] : form.getAll("team"), organizationWide
  };
  if (!remove && (!item.title || !item.startsOn || !item.endsOn || item.endsOn < item.startsOn
    || (!organizationWide && !item.departmentIds.length))) {
    notify("Enter a name and a valid date range, and choose the affected teams.", "error");
    return;
  }
  if (!remove) ui.drawer.eventDraft = item;
  await runMutation("schedule-event", {
    pending: "Updating events…", success: remove ? "Event removed." : "Event saved.",
    failure: "The event could not be updated."
  }, async () => {
    if (dataStore.mode === "demo") {
      state.scheduleEvents = state.scheduleEvents.filter((existing) => existing.id !== item.id);
      if (!remove) {
        item.id ||= crypto.randomUUID();
        state.scheduleEvents.push(item);
        state.scheduleEvents.sort((first, second) => first.startsOn.localeCompare(second.startsOn));
      }
      audit(remove ? "event.deleted" : "event.saved", "schedule_event", item.id, item.title);
    } else {
      Object.assign(state, await dataStore.saveScheduleEvent(item, remove));
    }
    await saveState();
    ui.drawer = { type: "events" };
  });
}

async function persistDailyChanges(changes){
 if(dataStore.mode==='demo'){saveDemoDailyChanges(state,changes,{role:effectiveRole(),profileId:currentProfile()?.id,managedIds:state.profiles.filter(canManageProfileDepartment).map(p=>p.id),today:todayIso});await saveState();}
 else {await dataStore.saveDailyChanges(changes);await reloadState({preserveDepartment:true,background:true});}
}

async function saveShiftOverride(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const profile = byId(state.profiles, ui.drawer.profileId);
  if (!profile || !canManageProfileDepartment(profile) || !editableDate(ui.drawer.date)) return;
  const startDate = form.get("startDate") || ui.drawer.date;
  const endDate = form.get("endDate") || startDate;
  const rangeStart = startDate <= endDate ? startDate : endDate;
  const rangeEnd = startDate <= endDate ? endDate : startDate;
  const targetDates = datesBetween(rangeStart, rangeEnd).filter(editableDate);
  if (!state.lowDaysEnabled && targetDates.some((date) => protectedDailyShift(profile.id, date))) {
    notify("The range includes Annual, a public holiday, or a Low Days shift. Review that date individually.", "error");
    return;
  }
  const selectedStatusId = form.get("statusId");
  const selectedStatus = byId(state.statuses, selectedStatusId);
  if (!selectedStatus || ![...rotationStatusIds, ...manualExceptionStatusIds].includes(selectedStatusId)) {
    notify("Choose a daily shift. Annual leave must go through requests.", "error");
    return;
  }
  const leadAssignmentsToReplace = selectedStatus && !isScheduleLeadAvailable(selectedStatus)
    ? assignedLeadDatesForProfile(profile.id, targetDates)
    : [];
  const payloads = targetDates.map((date) => {
    const existing = state.scheduleOverrides.find((entry) => entry.profileId === ui.drawer.profileId && entry.date === date);
    return {
      existing,
      payload: {
        id: existing?.id || makeId("ovr"),
        profileId: ui.drawer.profileId,
        date,
        statusId: selectedStatusId,
        ...(state.holidayShiftOverridesEnabled
          ? { holidayOverrideBatchId: publicHolidayForProfile(state, profile.id, date)?.batchId || null } : {}),
        note: form.get("note").trim()
      }
    };
  });
  await runMutation("shift-override", {
    pending: "Saving daily change...",
    success: "Daily change saved.",
    failure: "The daily change could not be saved."
  }, async () => {
    if(state.lowDaysEnabled){
      const changes=payloads.map(({payload})=>({...payload,expectedStatusId:scheduleFor(profile.id,payload.date).id}));
      await persistDailyChanges(changes);openLeadReplacement(leadAssignmentsToReplace);render();return;
    }
    for (const item of payloads) {
      await dataStore.upsertScheduleOverride(item.payload);
      if (item.existing) Object.assign(item.existing, item.payload);
      else state.scheduleOverrides.push(item.payload);
      audit("schedule.override", "schedule_override", item.payload.id, `${item.payload.date} set to ${item.payload.statusId}`);
    }
    await saveState();
    openLeadReplacement(leadAssignmentsToReplace);
    render();
  });
}

async function clearShiftOverride() {
  const workedGrant=timeOffUI?.enabled()&&state.timeOff.grants.find(g=>g.profileId===ui.drawer?.profileId&&g.workedDate===ui.drawer?.date);
  if(workedGrant){await timeOffCommandRestore(workedGrant.id);return;}

  const profile = byId(state.profiles, ui.drawer.profileId);
  if (!profile || !canManageProfileDepartment(profile) || !editableDate(ui.drawer.date)) return;
  const existing = state.scheduleOverrides.find((entry) => entry.profileId === ui.drawer.profileId && entry.date === ui.drawer.date);
  const credit = workedDayCredit(state, profile.id, ui.drawer.date);
  if (existing && credit && state.holidayEntitlementsEnabled && !credit.replacementDate && canManageLowDay(profile)) {
    ui.drawer = { type: "clear-worked-day", profileId: profile.id, date: existing.date };
    render();
    return;
  }
  if (!existing || protectedDailyShift(profile.id, ui.drawer.date)) return;
  const leadAssignments = assignedLeadDatesForProfile(profile.id, [existing.date]);
  await runMutation("shift-clear", {
    pending: "Clearing daily change...",
    success: "Daily change cleared.",
    failure: "The daily change could not be cleared."
  }, async () => {
    await dataStore.deleteScheduleOverride(existing);
    state.scheduleOverrides = state.scheduleOverrides.filter((entry) => entry.id !== existing.id);
    audit("schedule.override_cleared", "schedule_override", existing.id, `${existing.date} returned to rotation`);
    await saveState();
    openLeadReplacement(leadAssignments);
    render();
  });
}

async function clearWorkedDay(event) {
  event.preventDefault();
  const { profileId, date } = ui.drawer;
  const profile = byId(state.profiles, profileId);
  const credit = workedDayCredit(state, profileId, date);
  if (!credit || credit.replacementDate || !canManageLowDay(profile) || !editableDate(date)) return;
  const leadAssignments = assignedLeadDatesForProfile(profileId, [date]);
  await runMutation("low-day-clear", {
    pending: "Clearing worked shift…", success: "Worked shift and unused credit cleared.", failure: "The worked shift could not be cleared."
  }, async () => {
    if(state.timeOff?.automaticDailyWork){await persistDailyChanges([{profileId,date,clear:true,expectedStatusId:scheduleFor(profileId,date).id}]);openLeadReplacement(leadAssignments);return;}
    const result = dataStore.mode === "demo" ? clearDemoWorkedDay(state, credit) : await dataStore.clearWorkedDay(credit);
    if(result.workflowChanged){await reloadState({preserveDepartment:true,background:true});ui.drawer=null;openLeadReplacement(leadAssignments);return;}
    state.lowDayCredits = state.lowDayCredits.filter((item) => item.id !== credit.id);
    state.scheduleOverrides = state.scheduleOverrides.filter((item) => item.profileId !== profileId || item.date !== date);
    if (result.override) state.scheduleOverrides.push(result.override);
    applyAnnualBalanceResult(profile, result.refund);
    if (dataStore.mode === "demo") audit("low_day.work_cleared", "profile", profileId, date);
    if(dataStore.mode==='demo'&&timeOffUI?.enabled())for(const r of state.timeOff.requests.filter(r=>r.profileId===profileId))for(const d of r.days)if(d.date===date&&d.source==='annual'&&d.status==='worked')d.status='approved';
    await saveState();
    openLeadReplacement(leadAssignments);
  });
}

async function saveProfile(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const existing = byId(state.profiles, ui.drawer.profileId);
  const hadProfileAdmin = canManageProfiles();
  const canEditOwnIdentity = Boolean(existing && currentProfile()?.id === existing.id);
  const canEditProfileHierarchy = Boolean(existing && canEditHierarchy(existing));
  const canEditTeams = Boolean(existing && canEditProfileTeams(existing));
  if (!hadProfileAdmin && !canEditOwnIdentity && !canEditTeams) return;
  const departmentIds = hadProfileAdmin || canEditTeams
    ? form.getAll("departmentMembership").filter((departmentId, index, values) => departmentId && values.indexOf(departmentId) === index)
    : profileDepartmentIds(existing);
  const departmentId = hadProfileAdmin || canEditTeams ? (departmentIds[0] || null) : existing.departmentId;
  const chosenPlacement = form.get("scheduleGroupDepartmentId");
  const schedulePlacement = state.schedulePlacementEnabled && (hadProfileAdmin || canEditProfileHierarchy)
    && chosenPlacement !== null && (chosenPlacement || null) !== (existing?.scheduleGroupDepartmentId || null)
    ? chosenPlacement || null : undefined;
  const profile = {
    id: existing?.id || makeId("emp"),
    employeeId: existing?.employeeId || `SCH-${crypto.randomUUID().slice(0,8).toUpperCase()}`,
    email: hadProfileAdmin ? form.get("email") : existing.email,
    name: hadProfileAdmin || canEditOwnIdentity ? form.get("name") : existing.name,
    title: existing?.title || "Artist",
    seniorityLevel: hadProfileAdmin || canEditProfileHierarchy ? form.get("seniorityLevel") : existing.seniorityLevel,
    leadEligible: existing?.leadEligible ?? true,
    departmentId,
    departmentIds,
    scheduleGroupDepartmentId: schedulePlacement===undefined ? existing?.scheduleGroupDepartmentId || null : schedulePlacement,
    photo: existing?.photo || "",
    photoRef: existing?.photoRef || form.get("photoRef") || "",
    yearlyVacationDays: hadProfileAdmin ? Number(form.get("yearlyVacationDays")) : existing.yearlyVacationDays,
    remainingVacationDays: hadProfileAdmin ? Number(form.get("remainingVacationDays")) : existing.remainingVacationDays,
    basedIn: hadProfileAdmin ? form.get("basedIn") : existing.basedIn,
    annualCarriedDays: hadProfileAdmin ? Number(form.get("annualCarriedDays")) : existing.annualCarriedDays || 0,
    annualBalanceYear: existing?.annualBalanceYear || annualYear(),
    userId: existing?.userId || null
  };
  if (hadProfileAdmin || dataStore.mode === "demo") profile.title=derivedProfileTitle(state,profile);
  const previousPhotoRef = existing?.photoRef || "";
  const annualExpectation = { expectedAnnualYear: Number(form.get("annualBalanceYear")),
    expectedAnnualCarried: Number(form.get("expectedAnnualCarried")), expectedAnnualAllowance: Number(form.get("expectedAnnualAllowance")), expectedAnnualRemaining: Number(form.get("expectedAnnualRemaining")) };
  if (hadProfileAdmin && existing && dataStore.mode === "demo" && (
    annualExpectation.expectedAnnualYear !== annualYear() || annualExpectation.expectedAnnualYear !== existing.annualBalanceYear ||
    annualExpectation.expectedAnnualAllowance !== existing.yearlyVacationDays || annualExpectation.expectedAnnualRemaining !== existing.remainingVacationDays || annualExpectation.expectedAnnualCarried !== (existing.annualCarriedDays || 0)
  )) { notify("Annual balance changed. Refresh before editing so approved leave is preserved.", "error"); return; }
  await runMutation("profile-save", {
    pending: ui.pendingPhotoFile ? "Uploading photo and saving profile..." : "Saving profile...",
    success: result => `${existing ? "Profile saved." : "Profile created."}${result?.refreshFailed ? " Refresh to update the rest of the workspace." : ""}`,
    failure: "The profile could not be saved."
  }, async () => {
    let uploadedPhoto = null;
    try {
      if (ui.pendingPhotoFile && (hadProfileAdmin || canEditOwnIdentity)) {
        uploadedPhoto = await dataStore.uploadProfilePhoto(profile.id, ui.pendingPhotoFile, ui.pendingPhotoDataUrl);
        profile.photo = uploadedPhoto.url;
        profile.photoRef = uploadedPhoto.reference;
      }
      if (existing && !hadProfileAdmin) {
        if (canEditTeams) {
          const saved=await dataStore.updateProfileStructure(profile,canEditOwnIdentity,schedulePlacement);
          if(saved) Object.assign(profile,{title:saved.title,departmentId:saved.departmentId,departmentIds:saved.departmentIds,seniorityLevel:saved.seniorityLevel,structurePermissions:saved.structurePermissions});
        } else if (canEditOwnIdentity) await dataStore.updateOwnProfile(profile);
      } else if (existing) {
        const saved=await dataStore.updateProfile({ ...profile, ...annualExpectation },schedulePlacement);
        if(saved)Object.assign(profile,saved,{departmentIds,photo:uploadedPhoto?.url || saved.photo || profile.photo});
      }
      else {
        const saved=await dataStore.createProfile(profile,schedulePlacement);
        if(saved)Object.assign(profile,saved);
      }

      if (hadProfileAdmin && existing?.userId && form.get("role")) {
        const userRole = { userId: existing.userId, role: form.get("role") };
        await dataStore.upsertUserRole(userRole);
        const existingRole = state.userRoles?.find((role) => role.userId === userRole.userId);
        if (existingRole) Object.assign(existingRole, userRole);
        else {
          state.userRoles ||= [];
          state.userRoles.push(userRole);
        }
        if (existing.userId === currentUser()?.id) currentUser().role = userRole.role;
        audit("role.updated", "user_role", userRole.userId, `${profile.name} set to ${userRole.role}`);
      }
    } catch (error) {
      if (uploadedPhoto) await dataStore.deleteProfilePhoto(uploadedPhoto.reference).catch(() => {});
      throw error;
    }

    if (hadProfileAdmin || canEditProfileHierarchy) profile.scheduleGroupDepartmentId=profileSchedulePlacement(state,profile);
    if (dataStore.mode === "demo" && existing) {
      const balance=state.annualBalances?.find(b=>b.profileId===profile.id && b.year===profile.annualBalanceYear);
      if(balance) { const delta=profile.remainingVacationDays-balance.remaining; Object.assign(balance,{remaining:profile.remainingVacationDays,allowance:profile.yearlyVacationDays,carried:profile.annualCarriedDays}); propagateDemoAnnualCarry(state,profile,balance.year,delta); }
    }
    if (existing) Object.assign(existing, profile);
    else state.profiles.push(profile);
    if (uploadedPhoto && previousPhotoRef && previousPhotoRef !== uploadedPhoto.reference) {
      await dataStore.deleteProfilePhoto(previousPhotoRef).catch(() => {});
    }
    ui.pendingPhotoFile = null;
    ui.pendingPhotoDataUrl = "";
    if (dataStore.mode !== "supabase" || hadProfileAdmin || canEditOwnIdentity || !existing) {
      audit(existing ? "profile.updated" : "profile.created", "profile", profile.id, profile.email);
    }
    await saveState();
    const refreshed = dataStore.mode !== "supabase" || await reloadState({ preserveDepartment: true, background: true });
    ui.drawer = canViewProfile(profile) ? { type: "person", profileId: profile.id } : null;
    render();
    return { refreshFailed: !refreshed };
  });
}

async function saveOnboardingProfile(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const fullName = String(form.get("name") || "").trim();
  const previousPhotoRef = dataStore.onboardingSubmission?.photoRef || "";
  let uploadedPhoto = null;

  await runMutation("onboarding-save", {
    pending: ui.pendingOnboardingPhotoFile ? "Uploading photo and saving profile..." : "Saving profile...",
    success: "Your profile was submitted for Admin setup.",
    failure: "Your profile could not be submitted."
  }, async () => {
    try {
      if (ui.pendingOnboardingPhotoFile) {
        uploadedPhoto = await dataStore.uploadOnboardingPhoto(
          dataStore.session.user.id,
          ui.pendingOnboardingPhotoFile,
          ui.pendingOnboardingPhotoDataUrl
        );
      }
      await dataStore.saveMyOnboarding(fullName, uploadedPhoto?.reference || previousPhotoRef || null);
    } catch (error) {
      if (uploadedPhoto) await dataStore.deleteOnboardingPhoto(uploadedPhoto.reference).catch(() => {});
      throw error;
    }

    if (uploadedPhoto && previousPhotoRef && previousPhotoRef !== uploadedPhoto.reference) {
      await dataStore.deleteOnboardingPhoto(previousPhotoRef).catch(() => {});
    }
    ui.pendingOnboardingPhotoFile = null;
    ui.pendingOnboardingPhotoDataUrl = "";
    ui.editingPendingOnboarding = false;
  });
}

async function approveOnboardingProfile(event) {
  event.preventDefault();
  if (!canManageProfiles()) return;
  const submission = (state.onboardingSubmissions || []).find((item) => item.userId === ui.drawer.onboardingUserId);
  if (!submission) return;
  const profileId = String(new FormData(event.currentTarget).get("profileId") || "") || null;

  await runMutation("onboarding-approve", {
    pending: profileId ? "Linking account to profile..." : "Creating unassigned employee profile...",
    success: profileId ? "Account linked to the employee profile." : "Unassigned employee profile created.",
    failure: "The onboarding profile could not be approved."
  }, async () => {
    const linkedProfile = await dataStore.approveOnboarding(submission.userId, profileId);
    state = await dataStore.load();
    normalizeStateForUi();
    ui.drawer = linkedProfile?.id ? { type: "person", profileId: linkedProfile.id } : null;
  });
}

async function unlinkProfileAccount() {
  const profile = byId(state.profiles, ui.drawer.profileId);
  if (!profile?.userId || !canManageProfiles()) return;
  const previousUserId = profile.userId;
  await runMutation("profile-unlink", {
    pending: "Unlinking account...",
    success: "Account unlinked.",
    failure: "The account could not be unlinked."
  }, async () => {
    profile.userId = null;
    state.userRoles = (state.userRoles || []).filter((role) => role.userId !== previousUserId);
    audit("profile.unlinked", "profile", profile.id, `${profile.email} account link removed`);
    await dataStore.unlinkProfileAccount({ ...profile, userId: previousUserId });
    await saveState();
    ui.drawer = { type: "person", profileId: profile.id };
    render();
  });
}

async function deleteProfile() {
  const profile = byId(state.profiles, ui.drawer.profileId);
  if (!profile || !canManageProfiles()) return;
  const confirmed = confirm(`Delete ${profile.name}'s profile? This removes their schedule history, requests, rotations, and profile link from this app.`);
  if (!confirmed) return;

  const deletedPhotoRef = profile.photoRef || "";
  await runMutation("profile-delete", {
    pending: "Deleting profile...",
    success: "Profile deleted.",
    failure: "The profile could not be deleted."
  }, async () => {
    state.profiles = state.profiles.filter((item) => item.id !== profile.id);
    state.rotationVersions = state.rotationVersions.filter((rotation) => rotation.profileId !== profile.id);
    state.scheduleOverrides = state.scheduleOverrides.filter((override) => override.profileId !== profile.id);
    state.vacationRequests = state.vacationRequests.filter((request) => request.profileId !== profile.id);
    state.departmentLeads = state.departmentLeads.filter((lead) => lead.profileId !== profile.id);
    state.departmentLeadRotations = (state.departmentLeadRotations || []).filter((rotation) => !rotation.pattern.includes(profile.id));
    state.userRoles = (state.userRoles || []).filter((role) => role.userId !== profile.userId);
    state.auditLog = (state.auditLog || []).filter((entry) => entry.entityId !== profile.id && !entry.detail?.includes(profile.email));

    audit("profile.deleted", "profile", profile.id, `${profile.name} deleted`);
    await dataStore.deleteProfile(profile);
    if(state.specialLeave.occasions)state.specialLeave.occasions=state.specialLeave.occasions.filter(o=>o.profileId!==profile.id);
    const removedRequests=new Set(state.specialLeave.requests.filter(r=>r.profileId===profile.id).map(r=>r.id));
    state.specialLeave.requests=state.specialLeave.requests.filter(r=>!removedRequests.has(r.id));
    if(state.specialLeave.days)state.specialLeave.days=state.specialLeave.days.filter(d=>!removedRequests.has(d.requestId));
    if (deletedPhotoRef) await dataStore.deleteProfilePhoto(deletedPhotoRef).catch(() => {});
    await saveState();
    if (ui.profileViewId === profile.id) ui.profileViewId = null;
    ui.drawer = null;
    render();
  });
}

async function removeProfileDepartment() {
  const profile = byId(state.profiles, ui.drawer.profileId);
  const managedDepartmentId = managedDepartmentForProfile(profile);
  if (!profile || !managedDepartmentId || !canManageDepartmentMembers(managedDepartmentId)) return;
  if (isLead() && currentProfile()?.id === profile.id) return;
  const previousDepartmentId = profile.departmentId;
  const previousDepartmentIds = [...profileDepartmentIds(profile)];
  const previousDepartment = byId(state.departments, managedDepartmentId);
  const previousLeads = [...state.departmentLeads];
  await runMutation("profile-remove-department", {
    pending: "Removing department...",
    success: "Department removed from profile.",
    failure: "Unable to remove department."
  }, async () => {
    profile.departmentIds = profileDepartmentIds(profile).filter((departmentId) => departmentId !== managedDepartmentId);
    if (profile.departmentId === managedDepartmentId) profile.departmentId = profile.departmentIds[0] || null;
    state.departmentLeads = state.departmentLeads.filter((lead) => lead.profileId !== profile.id || lead.departmentId !== managedDepartmentId);
    ui.drawer = null;
    render();
    const saved=await dataStore.removeProfileFromDepartment(profile.id, managedDepartmentId);
    profile.title=saved?.title || derivedProfileTitle(state,profile);
    if (isAdmin()) profile.scheduleGroupDepartmentId=profileSchedulePlacement(state,profile);
    else if (profile.scheduleGroupDepartmentId === managedDepartmentId) profile.scheduleGroupDepartmentId=null;
    if (dataStore?.mode !== "supabase") {
      audit("profile.department_removed", "profile", profile.id, `${profile.name} removed from ${previousDepartment?.name || "department"}`);
    }
    await saveState();
  }).then((result) => {
    if (result.ok) return;
    profile.departmentId = previousDepartmentId;
    profile.departmentIds = previousDepartmentIds;
    state.departmentLeads = previousLeads;
    render();
  });
}

async function saveDepartment(event) {
  event.preventDefault();
  if (!canManageDepartments()) return;
  const form = new FormData(event.currentTarget);
  const existing = byId(state.departments, ui.drawer.departmentId);
  const department = {
    id: existing?.id || makeId("dep"),
    name: form.get("name").trim(),
    parentDepartmentId: form.get("parentDepartmentId") || null,
    coverageTarget: Number(form.get("coverageTarget") || 0)
  };
  await runMutation("department-save", {
    pending: "Saving department...",
    success: existing ? "Department saved." : "Department created.",
    failure: "The department could not be saved."
  }, async () => {
    const becomingContainer=isDepartmentContainer(state,department.id)||department.name.toLowerCase().replace(/[^a-z]/g,"")==="videounit";
    const newParent=department.parentDepartmentId;
    if ((becomingContainer&&state.profiles.some(p=>profileDepartmentIds(p).includes(department.id))) ||
      (newParent&&state.profiles.some(p=>profileDepartmentIds(p).includes(newParent)))) {
      throw new Error("Move people to Video Edit, Motion Graphics, or another team before making their department a container.");
    }
    await dataStore.upsertDepartment(department);
    department.isContainer=becomingContainer;
    if (existing) Object.assign(existing, department);
    else state.departments.push(department);
    if(newParent)byId(state.departments,newParent).isContainer=true;
    coverageTargets[department.id] = department.coverageTarget;
    saveCoverageTargets();
    audit(existing ? "department.updated" : "department.created", "department", department.id, department.name);
    await saveState();
    ui.drawer = { type: "department-detail", departmentId: department.id };
    render();
  });
}

async function deleteDepartment() {
  const department = byId(state.departments, ui.drawer.departmentId);
  if (!department || !canManageDepartments()) return;
  const previousDepartments = [...state.departments];
  const previousProfiles = state.profiles.map((profile) => ({ ...profile }));
  const previousLeads = [...state.departmentLeads];
  const previousSelectedDepartmentId = ui.selectedDepartmentId;
  const affectedProfiles = state.profiles.filter((profile) => profileBelongsToDepartment(profile, department.id));
  const confirmed = window.confirm(`Delete ${department.name}? ${affectedProfiles.length} ${affectedProfiles.length === 1 ? "person" : "people"} will become unassigned.`);
  if (!confirmed) return;

  await runMutation("department-delete", {
    pending: `Deleting ${department.name}...`,
    success: `${department.name} deleted. ${affectedProfiles.length} ${affectedProfiles.length === 1 ? "person is" : "people are"} now unassigned.`,
    failure: "The department could not be deleted."
  }, async () => {
    for (const profile of affectedProfiles) {
      profile.departmentIds = profileDepartmentIds(profile).filter((departmentId) => departmentId !== department.id);
      if (profile.departmentId === department.id) profile.departmentId = profile.departmentIds[0] || null;
      await dataStore.updateProfile(profile);
      profile.scheduleGroupDepartmentId=profileSchedulePlacement(state,profile);
    }
    state.departmentLeads = state.departmentLeads.filter((lead) => lead.departmentId !== department.id);
    state.departments = state.departments.filter((item) => item.id !== department.id);
    delete coverageTargets[department.id];
    saveCoverageTargets();
    if (ui.selectedDepartmentId === department.id) ui.selectedDepartmentId = state.departments[0]?.id || "";
    audit("department.deleted", "department", department.id, `${department.name} deleted`);
    await dataStore.deleteDepartment(department);
    await saveState();
    ui.drawer = null;
    ui.activeView = "team";
    render();
  }).then((result) => {
    if (result.ok) return;
    state.departments = previousDepartments;
    state.profiles = previousProfiles;
    state.departmentLeads = previousLeads;
    ui.selectedDepartmentId = previousSelectedDepartmentId;
    render();
  });
}

async function assignDepartmentMembers(event) {
  event.preventDefault();
  const department = byId(state.departments, ui.drawer.departmentId);
  if (!department || !canManageDepartmentMembers(department.id)) return;
  const form = new FormData(event.currentTarget);
  const profileIds = form.getAll("profileId");
  if (!profileIds.length) return;
  await runMutation("department-members", {
    pending: "Adding selected members...",
    success: `${profileIds.length} ${profileIds.length === 1 ? "member" : "members"} added.`,
    failure: "Selected members could not be added."
  }, async () => {
    for (const profileId of profileIds) {
      const profile = byId(state.profiles, profileId);
      if (!profile) continue;
      profile.departmentId = department.id;
      profile.departmentIds = [department.id];
      const saved=await dataStore.addProfileToDepartment(profile.id, department.id);
      profile.title=saved?.title || derivedProfileTitle(state,profile);
      if (dataStore?.mode !== "supabase") {
        audit("profile.department_assigned", "profile", profile.id, `${profile.name} added to ${department.name}`);
      }
    }
    await saveState();
    ui.drawer = { type: "department-detail", departmentId: department.id };
    render();
  });
}

async function saveVacationRequest(event) {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const profile = byId(state.profiles, form.get("profileId"));
  if (!canRequestVacationFor(profile)) return;
  const eligibleDates = annualEligibleDates(profile.id, form.get("startDate"), form.get("endDate"));
  if (!eligibleDates.length) {
    notify("This range has no eligible working days. Weekend, Sick, and existing Annual days are excluded.", "error");
    return;
  }
  const request = {
    id: makeId("vac"),
    profileId: form.get("profileId"),
    startDate: form.get("startDate"),
    endDate: form.get("endDate"),
    reason: form.get("reason"), chargeYear:Number(form.get("chargeYear")),
    status: "pending",
    requestedAt: new Date().toISOString(),
    decidedBy: null,
    decidedAt: null,
    deductedDays: 0
  };
  await runMutation("vacation-request", {
    pending: "Submitting annual request...",
    success: "Annual request submitted.",
    failure: "The annual request could not be submitted."
  }, async () => {
    state.vacationRequests.unshift(request);
    audit("vacation.requested", "vacation_request", request.id, `${request.startDate} to ${request.endDate}`);
    await dataStore.createVacationRequest(request);
    await saveState();
    ui.activeView = "requests";
    ui.drawer = null;
    render();
  });
}

async function decideRequest(requestId, decision) {
  const request = byId(state.vacationRequests, requestId);
  const profile = byId(state.profiles, request?.profileId);
  if (!request || !profile || request.status !== "pending" || !canManageProfileDepartment(profile)) return;
  const eligibleDates = annualEligibleDates(profile.id, request.startDate, request.endDate);
  const days = eligibleDates.length;
  if (decision === "approved" && !days) {
    notify("No eligible working days remain. Weekend, Sick, and existing Annual days cannot be approved again.", "error");
    return;
  }
  const leadAssignmentsToReplace = decision === "approved"
    ? assignedLeadDatesForProfile(profile.id, eligibleDates)
    : [];
  await runMutation("vacation-decision", {
    pending: decision === "approved" ? "Approving request..." : "Rejecting request...",
    success: decision === "approved" ? "Request approved." : "Request rejected.",
    failure: "The request decision could not be saved."
  }, async () => {
    if (dataStore?.mode === "supabase") {
      await dataStore.updateVacationDecision({ ...request, status: decision }, profile, []);
      audit(`vacation.${decision}`, "vacation_request", request.id, `${days} work days`);
      await reloadState({ preserveDepartment: true });
      openLeadReplacement(leadAssignmentsToReplace);
      render();
      return;
    }

    const changedOverrides = [];
    if (decision === "approved") request.deductedDaysByYear = deductDemoAnnual(state, profile, eligibleDates, request.chargeYear);
    request.status = decision;
    request.decidedBy = currentUser().id;
    request.decidedAt = new Date().toISOString();
    request.deductedDays = decision === "approved" ? days : 0;

    if (decision === "approved") {
      for (const date of eligibleDates) {
        const existing = state.scheduleOverrides.find((entry) => entry.profileId === profile.id && entry.date === date);
        const payload = { id: existing?.id || makeId("ovr"), profileId: profile.id, date, statusId: "vacation", note: `Vacation request ${request.id}` };
        if (existing) Object.assign(existing, payload);
        else state.scheduleOverrides.push(payload);
        changedOverrides.push(payload);
      }
    }

    audit(`vacation.${decision}`, "vacation_request", request.id, `${days} work days`);
    await dataStore.updateVacationDecision(request, profile, changedOverrides);
    await saveState();
    openLeadReplacement(leadAssignmentsToReplace);
    render();
  });
}

async function persistDailyLead({ departmentId, date, profileId }) {
  if (!canManageDepartment(departmentId) || !editableDate(date)) throw new Error("This date or department is locked.");
  if (profileId && !availableLeadCandidates(departmentId, date).some((profile) => profile.id === profileId)) {
    throw new Error("Choose a team member who is available on that date.");
  }
  const existing = dailyLeadOverrideForDate(departmentId, date);
  if (!profileId && !existing) return;
  if (!profileId) {
    await dataStore.deleteDailyLead(existing);
    state.departmentLeads = state.departmentLeads.filter((item) => item.id !== existing.id);
    audit("department.lead_cleared", "department_lead", existing.id, `${date} returned to weekly lead rotation`);
    return;
  }
  const payload = { id: existing?.id || makeId("lead"), departmentId, date, profileId };
  await dataStore.upsertDailyLead(payload);
  if (existing) Object.assign(existing, payload);
  else state.departmentLeads.push(payload);
  audit("department.lead_set", "department_lead", payload.id, `${date} lead`);
}

async function persistDailyLeadBatch(rows){
  for(const {departmentId,date,profileId} of rows){if(!canManageDepartment(departmentId)||!editableDate(date)||isRolePreviewActive())throw new Error('This date or department is locked.');if(profileId&&!availableLeadCandidates(departmentId,date).some(p=>p.id===profileId))throw new Error('Choose a team member who is available on that date.');}
  const keys=new Set(rows.map(r=>r.departmentId+'/'+r.date));let saved;
  if(dataStore.mode==='supabase')saved=await dataStore.saveDailyLeadAssignments(rows);
  else saved=rows.filter(r=>r.profileId).map(r=>({...r,id:dailyLeadOverrideForDate(r.departmentId,r.date)?.id||makeId('lead')}));
  state.departmentLeads=state.departmentLeads.filter(r=>!keys.has(r.departmentId+'/'+r.date)).concat(saved);
  if(dataStore.mode!=='supabase')for(const row of rows)audit(row.profileId?'department.lead_set':'department.lead_cleared','department',row.departmentId,row.date+' lead');
  await saveState();
}
async function saveLead(event) {
  event.preventDefault();if(isMutationPending()||isRolePreviewActive())return;
  const replacement=ui.drawer.replacement,assignments=leadGridAssignments(),returnDrawer=ui.drawer.returnDrawer;
  const rows=assignments.filter(r=>Object.hasOwn(ui.drawer.choices||{},r.departmentId+'/'+r.date)).map(r=>({...r,profileId:ui.drawer.choices[r.departmentId+'/'+r.date]}));
  if(!rows.length||!ui.schedulerEditMode&&!replacement)return;
  if(!replacement){for(const row of rows)stageDailyLead(row.departmentId,row.date,row.profileId);ui.drawer=null;renderWithScheduleScroll();return;}
  await runMutation('daily-lead',{pending:'Saving leads…',success:'Lead assignments saved.',failure:'Lead assignments could not be saved.'},async()=>{await persistDailyLeadBatch(rows);openLeadReplacement(assignments,returnDrawer);});
}

async function saveLeadRotation(event) {
  event.preventDefault();
  const departmentId = ui.selectedDepartmentId;
  if (!canManageDepartment(departmentId)) return;
  const form = new FormData(event.currentTarget);
  const effectiveStart = form.get("effectiveStart");
  if (!effectiveStart || (!editableDate(effectiveStart) && !isAdmin())) return;
  const pattern = weekDays.map((_, index) => form.get(`lead-${index}`));
  if (pattern.some((profileId) => profileId && !leadCandidates(departmentId).some((profile) => profile.id === profileId))) {
    notify("Every weekday needs a person from this department.", "error");
    return;
  }
  const existing = (state.departmentLeadRotations || []).find((rotation) => rotation.departmentId === departmentId && rotation.effectiveStart === effectiveStart);
  const payload = {
    id: existing?.id || makeId("lead-rotation"),
    departmentId,
    effectiveStart,
    pattern
  };
  await runMutation("lead-rotation", {
    pending: "Saving department lead rotation...",
    success: "Department lead rotation saved.",
    failure: "The department lead rotation could not be saved."
  }, async () => {
    await dataStore.upsertDepartmentLeadRotation(payload);
    state.departmentLeadRotations ||= [];
    if (existing) Object.assign(existing, payload);
    else state.departmentLeadRotations.push(payload);
    audit("department.lead_rotation_saved", "department_lead_rotation", payload.id, `${effectiveStart} weekly lead pattern`);
    await saveState();
    render();
  });
}

function passwordRecoveryRedirectUrl() {
  return authRedirectUrl();
}

function authRedirectUrl() {
  const url = new URL(location.href);
  url.search = "";
  url.hash = "";
  return `${url.origin}${url.pathname}`;
}

async function saveRotationEditMode(futurePolicy = "") {
  const departmentId = ui.selectedDepartmentId;
  const policy = ["keep", "replace"].includes(futurePolicy) ? futurePolicy : "";
  if(isDepartmentContainer(state,departmentId)&&!state.rotationTeamScopesEnabled){notify('Apply migration 049 before editing rotations from a combined department view.','error');return;}
  let changes = policy && ui.drawer?.type === "rotation-future" ? ui.drawer.changes
    : departmentRotationDrafts().map(item => ({ ...item, effectiveStart: item.effectiveStart || ui.rotationLeadEffectiveStart }));
  if (!canManageDepartment(departmentId) || isRolePreviewActive() || !changes.length) return;
  if(changes.some(r=>r.effectiveEnd&&r.effectiveEnd<r.effectiveStart||r.alsoRange&&(!r.alsoRange.start||!r.alsoRange.end||r.alsoRange.end<r.alsoRange.start||!editableDate(r.alsoRange.start)))){notify('Choose an allowed start and end date for each rotation range.','error');return;}
  if (changes.some(item => !item.effectiveStart || (!isAdmin() && item.effectiveStart < todayIso))) {
    notify("Choose today or a future effective start for every changed person.", "error"); return;
  }
  changes=changes.map(item=>({...item,expectedRanges:rotationRangeSnapshot(state.rotationRanges,item.profileId)}));
  if (!policy) {
    changes = changes.map(item => ({ ...item, expectedFuture: rotationFutureVersions(state, departmentId, item) }));
    if (changes.some(item => item.expectedFuture.rotations.length || item.expectedFuture.leads.length)) {
      ui.drawer = { type: "rotation-future", changes }; ui.notice = ""; render(); return;
    }
  } else changes = changes.map(item => ({ ...item, futurePolicy: policy }));
  await runMutation("rotation-edit-save", {
    pending: "Saving rotation edits...",
    success: `Saved ${changes.length} rotation ${changes.length === 1 ? "change" : "changes"}.${policy === "keep" ? " Later versions kept." : ""}`,
    failure: "The rotation edits could not be saved."
  }, async () => {
    const result = await dataStore.saveRotationDrafts(departmentId, changes,{rangesEnabled:state.rotationRangesEnabled,teamScopes:state.rotationTeamScopesEnabled});
    if(result.rotationRanges)state.rotationRanges=result.rotationRanges;
    if(result.inheritedLeadRotations)state.inheritedLeadRotations=result.inheritedLeadRotations;
    const resetIds = new Set(result.resetProfileIds);
    const removedIds = new Set(result.removedRotationIds || []);
    state.rotationVersions = state.rotationVersions.filter(item => !resetIds.has(item.profileId) && !removedIds.has(item.id));
    for (const rotation of result.rotations) {
      const existing = byId(state.rotationVersions, rotation.id) || state.rotationVersions.find(item => item.profileId === rotation.profileId && item.effectiveStart === rotation.effectiveStart);
      if (existing) Object.assign(existing, rotation);
      else state.rotationVersions.push(rotation);
    }
    state.departmentLeadRotations.forEach(row => { row.pattern = row.pattern.map(id => resetIds.has(id) ? "" : id); });
    const incomingLeads = new Map(result.leadRotations.map(row => [row.id, row]));
    const existingLeadIds = new Set(state.departmentLeadRotations.map(row => row.id));
    state.departmentLeadRotations = [...state.departmentLeadRotations
      .filter(row => !(result.leadDepartmentIds||[departmentId]).includes(row.departmentId) || incomingLeads.has(row.id))
      .map(row => incomingLeads.get(row.id) || row),
      ...result.leadRotations.filter(row => !existingLeadIds.has(row.id))];
    if (dataStore.mode === "demo") changes.forEach(item => audit(item.action === "reset" ? "rotation.reset" : item.action === "move" ? "rotation.date_corrected" : "rotation.saved", "profile", item.profileId, `${item.effectiveStart}: rotation change saved`));
    await saveState();
    ui.rotationDrafts = ui.rotationDrafts.filter(item => item.departmentId !== departmentId);
    persistRotationDrafts();
    ui.rotationLeadDraftPattern = null;
    ui.drawer = null;
    render();
  });
}

async function saveSchedulerLeadDrafts() {
  if (!ui.schedulerEditMode) {
    notify("Turn on Edit daily leads before saving lead assignments.", "error");
    return;
  }
  if (!canManageDepartment(ui.selectedDepartmentId)) return;
  const drafts = [...ui.schedulerLeadDrafts];
  await runMutation("scheduler-edit-save", {
    pending: "Saving scheduler edits...",
    success: drafts.length ? `Saved ${drafts.length} lead ${drafts.length === 1 ? "change" : "changes"}.` : "No staged scheduler changes.",
    failure: "The scheduler edits could not be saved."
  }, async () => {
    if(drafts.length)await persistDailyLeadBatch(drafts);
    ui.schedulerEditMode = false;
    ui.schedulerLeadDrafts = [];
    render();
  });
}

function bindDayEditorPreview() {
  const form = document.querySelector("#day-bulk-form");
  const preview = document.querySelector("[data-day-projection]");
  if (!form || !preview) return;
  const target = Number(preview.dataset.target || 0);
  const update = () => {
    const statusIds = [];
    let changed = 0;
    form.querySelectorAll("[data-bulk-row]").forEach((row) => {
      const clear = row.querySelector('input[name^="clear-"]')?.checked;
      const selectedStatusId = clear
        ? row.dataset.clearStatus
        : row.querySelector('input[type="radio"]:checked')?.value || row.dataset.originalStatus;
      const note = row.querySelector('input[name^="note-"]')?.value.trim();
      statusIds.push(selectedStatusId);
      if (selectedStatusId !== row.dataset.originalStatus || note) changed += 1;
    });
    const projected = coverageCountForStatusIds(statusIds);
    preview.classList.toggle("low", target > 0 && projected.available < target);
    preview.querySelector("[data-projected-available]").textContent = projected.available;
    preview.querySelector("[data-projected-unavailable]").textContent = projected.unavailable;
    preview.querySelector("[data-projected-away]").textContent = projected.away;
    preview.querySelector("[data-projected-changes]").textContent = changed;
  };
  form.addEventListener("change", update);
  form.addEventListener("input", update);
  update();
}

async function saveDayBulkOverrides(event) {
  event.preventDefault();
  const date = ui.drawer.date;
  if (!canManageDepartment(ui.selectedDepartmentId) || !editableDate(date)) return;
  const form = new FormData(event.currentTarget);
  const profiles = visibleProfiles().filter((profile) => profileDepartmentIds(profile).includes(ui.selectedDepartmentId));
  const changed = [];
  const cleared = [];

  for (const profile of profiles) {
    const statusId = form.get(`status-${profile.id}`);
    const originalStatusId = form.get(`original-${profile.id}`);
    const note = (form.get(`note-${profile.id}`) || "").trim();
    const shouldClear = form.get(`clear-${profile.id}`) === "on";
    const existing = state.scheduleOverrides.find((entry) => entry.profileId === profile.id && entry.date === date);
    if (!statusId || existing?.statusId === "low_day") continue;
    if (shouldClear) {
      if (!existing) continue;
      cleared.push(existing);
      continue;
    }
    if (!existing && statusId === originalStatusId && !note) continue;

    const payload = {
      id: existing?.id || makeId("ovr"),
      profileId: profile.id,
      date,
      statusId,
      note
    };
    changed.push({ existing, payload });
  }

  await runMutation("day-bulk", {
    pending: "Saving daily changes...",
    success: "Daily changes saved.",
    failure: "The daily changes could not be saved."
  }, async () => {
    if(state.lowDaysEnabled){
      const changes=[...cleared.map(o=>({profileId:o.profileId,date,clear:true,expectedStatusId:scheduleFor(o.profileId,date).id})),...changed.map(({payload})=>({...payload,expectedStatusId:scheduleFor(payload.profileId,date).id}))];
      if(changes.length)await persistDailyChanges(changes);ui.drawer=null;render();return;
    }
    for (const existing of cleared) {
      state.scheduleOverrides = state.scheduleOverrides.filter((entry) => entry.id !== existing.id);
      audit("schedule.override_cleared", "schedule_override", existing.id, `${existing.date} returned to rotation`);
      await dataStore.deleteScheduleOverride(existing);
    }

    for (const item of changed) {
      if (item.existing) Object.assign(item.existing, item.payload);
      else state.scheduleOverrides.push(item.payload);
      audit("schedule.override", "schedule_override", item.payload.id, `${item.payload.date} set to ${item.payload.statusId}`);
      await dataStore.upsertScheduleOverride(item.payload);
    }

    await saveState();
    ui.drawer = null;
    render();
  });
}

async function saveRotation(event) {
  event.preventDefault();
  stageRotationDrawer();
}

async function resetPersonRotation() {
  const profileId = ui.drawer?.profileId;
  if (!isAdmin() || !byId(state.profiles, profileId) || ui.drawer?.type !== "rotation-delete") return;
  ui.rotationDrafts = ui.rotationDrafts.filter(item => item.departmentId !== ui.selectedDepartmentId || item.profileId !== profileId);
  ui.rotationDrafts.push({ departmentId: ui.selectedDepartmentId, profileId, action: "reset" });
  persistRotationDrafts();
  ui.rotationClipboard = null;
  ui.drawer = null;
  render();
}

async function pasteDepartmentRotation(event) {
  event.preventDefault();
  const departmentId = ui.drawer?.departmentId;
  if (departmentId !== ui.selectedDepartmentId || !canManageDepartment(departmentId)) return;
  const pattern = [...ui.drawer.patternDraft];
  const form = new FormData(event.currentTarget);
  const override = form.get("effectiveStart") !== ui.rotationLeadEffectiveStart ? form.get("effectiveStart") : null;
  for (const profile of departmentProfiles()) {
    ui.drawer = { type: "rotation-detail", profileId: profile.id, patternDraft: [...pattern], preserveLeads: true };
    rotationDrawer();
    ui.drawer.effectiveStart = override;
    stageRotationDrawer();
  }
  ui.drawer = null; render();
}

async function applyRotationPatterns(departmentId, effectiveStart, patterns) {
  if (!canManageDepartment(departmentId) || !patterns.length) return;
  if (!effectiveStart || (!isAdmin() && effectiveStart < todayIso)) {
    notify("Choose today or a future effective start.", "error");
    return;
  }
  if (patterns.some((item) => !canManageProfileDepartment(byId(state.profiles, item.profileId))
    || !profileBelongsToDepartment(byId(state.profiles, item.profileId), departmentId)
    || item.pattern.length !== 7 || item.pattern.some((id) => !rotationStatusIds.includes(id)))) return;
  await runMutation("rotation-save", {
    pending: "Saving rotations...",
    success: patterns.length === 1 ? "Rotation saved." : `Saved ${patterns.length} rotations.`,
    failure: "The rotations could not be saved."
  }, async () => {
    const rows = await dataStore.applyRotationPatterns(departmentId, effectiveStart, patterns);
    for (const rotation of rows) {
      const existing = state.rotationVersions.find((item) => item.profileId === rotation.profileId && item.effectiveStart === rotation.effectiveStart);
      if (existing) Object.assign(existing, rotation);
      else state.rotationVersions.push(rotation);
      audit("rotation.saved", "rotation_version", rotation.id, `${rotation.effectiveStart}: weekly pattern saved`);
    }
    await saveState();
    ui.drawer = null;
    render();
  });
}

async function saveStatus(event) {
  event.preventDefault();
  if (!canManageSystemSettings()) return;
  const form = new FormData(event.currentTarget);
  const existing = byId(state.statuses, ui.drawer.statusId);
  const payload = {
    id: String(form.get("id")).trim().toLowerCase().replace(/\s+/g, "-"),
    label: form.get("label"),
    color: "#991b1b",
    kind: form.get("kind")
  };
  await runMutation("status-save", {
    pending: "Saving status...",
    success: existing ? "Status saved." : "Status created.",
    failure: "The status could not be saved."
  }, async () => {
    if (existing) Object.assign(existing, payload);
    else state.statuses.push(payload);
    audit("status.saved", "status", payload.id, payload.label);
    await dataStore.upsertStatus(payload);
    await saveState();
    ui.drawer = null;
    render();
  });
}

async function reloadState(options = {}) {
  invalidateAnalytics();
  const previousDepartmentId = ui.selectedDepartmentId;
  if (!options.background) {
    ui.loading = true;
    ui.error = "";
    render();
  }
  try {
    state = await dataStore.load();
    normalizeStateForUi();
    ui.selectedDepartmentId = options.preserveDepartment && visibleDepartments().some(department => department.id === previousDepartmentId)
      ? previousDepartmentId : state.departments[0]?.id;
    syncHierarchyDepartmentSelection();
    return true;
  } catch (error) {
    const message = error.message || "Unable to load live scheduler data.";
    if (!options.background) ui.error = message;
    if (/session|jwt|invalid|expired/i.test(message)) {
      await dataStore.signOut();
      dataStore.session = null;
    }
    return false;
  } finally {
    if (!options.background) {
      ui.loading = false;
      render();
    }
  }
}

async function boot() {
  try {
    dataStore = await createSupabaseStore();
    if (dataStore.passwordRecovery?.status === "ready") {
      ui.authMode = "reset-password";
    } else if (dataStore.passwordRecovery?.status === "error") {
      ui.authMode = "forgot-password";
      ui.error = dataStore.passwordRecovery.message;
    } else if (dataStore.oauthCallback?.status === "error") {
      ui.authMode = "sign-in";
      ui.error = dataStore.oauthCallback.message;
    }
    state = await dataStore.load();
    normalizeStateForUi();
    ui.selectedDepartmentId = state.departments[0]?.id;
    syncHierarchyDepartmentSelection();
  } catch (error) {
    ui.error = error.message || "Unable to load scheduler.";
    if (dataStore?.mode === "supabase" && /session|jwt|invalid|expired/i.test(ui.error)) {
      await dataStore.signOut();
      dataStore.session = null;
    }
    if (appConfig.demoMode) {
      dataStore = {
        mode: "demo",
        async persist() {},
        async reset() {}
      };
      state = loadState();
      normalizeStateForUi();
      syncHierarchyDepartmentSelection();
    }
  } finally {
    ui.loading = false;
    render();
  }
}

let observedAnnualYear = annualYear();
async function refreshAtAnnualBoundary() {
  const year = annualYear();
  if (year === observedAnnualYear || !dataStore || ui.loading || ui.drawer || isMutationPending()
    || (dataStore.mode === "supabase" && !dataStore.session)) return;
  observedAnnualYear = year;
  await reloadState({ preserveDepartment: true });
}
setInterval(refreshAtAnnualBoundary, 60_000);
window.addEventListener("focus", refreshAtAnnualBoundary);
document.addEventListener("visibilitychange", () => { if (!document.hidden) void refreshAtAnnualBoundary(); });

async function timeOffCommandRestore(grantId){
 await runMutation('holiday-work-restore',{pending:'Restoring holiday…',success:'Holiday restored.',failure:'The holiday could not be restored.'},async()=>{
  if(dataStore.mode==='demo'){applyDemoTimeOff(state,'restore_work',{grantId},{role:effectiveRole(),profileId:currentProfile()?.id,managedIds:state.profiles.filter(canManageProfileDepartment).map(p=>p.id),today:todayIso});await saveState();}
  else{await dataStore.timeOffCommand('restore_work',{grantId});await reloadState({preserveDepartment:true,background:true});}
  ui.drawer=null;render();
 });
}
timeOffUI=createTimeOffUI({
 departments:staffingDepartments,allocationDepartment:()=>ui.peopleDepartmentId!=="all"?ui.peopleDepartmentId:ui.selectedDepartmentId,staffing:staffingWarnings,
 schedule:scheduleFor,presentation:shiftPresentation,staffingRows,staffingMarkers:rows=>renderStaffingDateMarkers(state,rows),
 impact:(p,dates)=>{const people=visibleProfiles().filter(person=>profileDepartmentIds(person).some(id=>profileDepartmentIds(p).includes(id)));const department=byId(state.departments,p.departmentId);return dates.map(date=>{const before=coverageForDate(people,date).available,shift=scheduleFor(p.id,date);return {date,before,after:Math.max(0,before-(shift.kind==='working'&&shift.id!=='ground'?1:0)),target:coverageTargetForDepartment(department),events:scopedEvents(profileDepartmentIds(p),date,date).map(e=>e.title)};});},
 icons,state:()=>state,ui:()=>ui,profile:currentProfile,userId:()=>currentUser()?.id,today:todayIso,
 supervisor:()=>isAdmin()||isLead(),admin:isAdmin,readonly:isRolePreviewActive,
 manage:p=>isAdmin()||canManageProfileDepartment(p),manageDepartment:canManageDepartment,name:profileName,avatar,topbar:renderTopbar,render,notify,
 async mutate(action,input,done){
  if(isRolePreviewActive()||isMutationPending())return;
  const affected=['allocate','create_holiday'].includes(action)?input.batches||[]:action==='submit'&&input.direct?[input]:action==='decide'&&input.decision==='approved'?[{profileId:state.timeOff.requests.find(r=>r.id===input.requestId)?.profileId,dates:input.dates||state.timeOff.requests.find(r=>r.id===input.requestId)?.days.filter(d=>d.status==='pending').map(d=>d.date)||[]}]:[];
  const leads=affected.flatMap(p=>assignedLeadDatesForProfile(p.profileId,p.dates));
  await runMutation('time-off-'+action,{pending:'Saving time off…',success:'Time off updated.',failure:'The time-off change could not be saved.'},async()=>{
   let result;
   if(dataStore.mode==='demo'){
    const value=applyDemoTimeOff(state,action,input,{role:effectiveRole(),profileId:currentProfile()?.id,managedIds:state.profiles.filter(canManageProfileDepartment).map(p=>p.id),today:todayIso});
    result=['announce','create_holiday'].includes(action)?{holidayId:value}:action==='submit'?{requestId:value}:{};
    audit('time_off.'+action,'profile',input.profileId||currentProfile()?.id,'Time-off workflow');await saveState();
   }else{result=await dataStore.timeOffCommand(action,input);if(!await reloadState({preserveDepartment:true,background:true}))throw new Error('Saved successfully, but refresh failed. Reload before making another change.');}
   if(done)done(result);
   if(leads.length)openLeadReplacement(leads,ui.drawer);
   render();
  });
 }
});

boot();
