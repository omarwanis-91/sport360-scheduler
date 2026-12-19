import {initializeTimeOff} from "./timeOff.mjs";
import { appConfig, supabaseConfig } from "./config.js";
import { seedState } from "./data.js";
import { weeklyLeadPattern, applyExplicitLeadDays, applyRotationDrafts, rotationFutureVersions,rotationRangeSnapshot } from "./scheduleLogic.mjs";
import { annualYear, syncDemoAnnualBalances } from "./annualBalances.mjs";
import { normalizeDemoProfileStructure, profileTeamIds, derivedProfileTitle, isDepartmentContainer } from "./profileStructure.mjs";
import { scopedAnalyticsState } from "./analyticsLogic.mjs";
import { initializeDemoSpecialLeave } from "./specialLeave.mjs";

const profilePhotoPrefix = "storage:profile-photos/";
const onboardingPhotoPrefix = "storage:profile-onboarding-photos/";

export function shouldUseSupabase() {
  return Boolean(!appConfig.demoMode && supabaseConfig.url && supabaseConfig.anonKey);
}

export async function createSupabaseStore() {
  if (!shouldUseSupabase()) return createLocalStore();
  const client = createRestClient();
  await client.completeOAuthCallback();
  return createRemoteStore(client);
}

function createLocalStore() {
  const storageKey = "sport360-scheduler-state";
  return {
    mode: "demo",
    async getAnalytics(params) {
      const state=await this.load();
      const user=state.users.find(u=>u.id===state.currentUserId);
      const role=state.userRoles?.find(r=>r.userId===user?.id)?.role || user?.role;
      return scopedAnalyticsState(state,{...params,role,profileId:state.profiles.find(p=>p.userId===user?.id)?.id});
    },
    async load() {
      const stored = localStorage.getItem(storageKey);
      const state = normalizeDemoProfileStructure(syncDemoAnnualBalances(stored ? JSON.parse(stored) : structuredClone(seedState)));
      if(state.timeOff?.enabled)initializeTimeOff(state);
      state.staffing ||= {enabled:true,rules:[]};
      state.publicHolidays ||= [];
      state.lowDayCredits ||= [];
      state.lowDaysEnabled = true;
      state.holidaySelectionEnabled = true;
      state.holidayShiftOverridesEnabled = true;
      state.holidayEntitlementsEnabled = true;
      state.schedulePlacementEnabled = true;
      state.lowDayExpiryDays ||= 30;
      state.holidayEntitlements ||= [];
      state.scheduleEvents ||= [];
      state.eventsEnabled = true;
      state.rotationRanges||=[];state.rotationRangesEnabled=true;state.rotationTeamScopesEnabled=true;state.rotationCopyTeamsEnabled=true;
      initializeDemoSpecialLeave(state);
      localStorage.setItem(storageKey, JSON.stringify(state));
      return state;
    },
    async persist(state) {
      localStorage.setItem(storageKey, JSON.stringify(normalizeDemoProfileStructure(syncDemoAnnualBalances(state))));
    },
    async reset() {
      localStorage.removeItem(storageKey);
    },
    async signIn() {},
    async signInWithGoogle() {},
    async signUp() {},
    async requestPasswordReset() {},
    async completePasswordRecovery() {},
    async cancelPasswordRecovery() {},
    async signOut() {},
    async createProfile() {},
    async updateProfile() {},
    async updateOwnProfile() {},
    async updateProfileHierarchy() {},
    async updateProfileStructure(profile) {
      const stored=await this.load(),user=stored.users.find(u=>u.id===stored.currentUserId);
      const role=stored.userRoles?.find(r=>r.userId===user?.id)?.role||user?.role;
      const actor=stored.profiles.find(p=>p.userId===user?.id),before=stored.profiles.find(p=>p.id===profile.id);
      const scope=profileTeamIds(stored,actor),prior=profileTeamIds(stored,before);
      if(role!=="admin" && (role!=="lead" || actor?.seniorityLevel!=="manager" || !scope.length))throw new Error("Only Admin or a Manager with Lead access can change team structure");
      if(role!=="admin" && (stored.userRoles?.find(r=>r.userId===before?.userId)?.role||stored.users.find(u=>u.id===before?.userId)?.role)==="admin")throw new Error("Only Admin can change the Admin profile");
      if(profile.departmentIds.some(id=>isDepartmentContainer(stored,id)||!scope.includes(id)))throw new Error("Choose only your own teams");
      if(profile.id===actor?.id && scope.some(id=>!profile.departmentIds.includes(id)))throw new Error("Managers cannot remove their own team access");
      if(before.seniorityLevel!==profile.seniorityLevel && prior.some(id=>!scope.includes(id)))throw new Error("Position changes require management of all of this person's teams");
      const departmentIds=[...new Set([...prior.filter(id=>!scope.includes(id)),...profile.departmentIds])];
      return {...profile,departmentIds,departmentId:departmentIds[0]||null,title:derivedProfileTitle(stored,{...profile,departmentId:null,departmentIds})};
    },
    async addProfileToDepartment() {},
    async removeProfileFromDepartment() {},
    async setProfileDepartments() {},
    async upsertUserRole() {},
    async unlinkProfileAccount() {},
    async deleteProfile() {},
    async upsertDepartment() {},
    async deleteDepartment() {},
    async upsertScheduleOverride() {},
    async deleteScheduleOverride() {},
    async createVacationRequest() {},
    async updateVacationDecision() {},
    async upsertDailyLead() {},
    async deleteDailyLead() {},
    async upsertDepartmentLeadRotation() {},
    async upsertRotation() {},
    async savePersonRotation(departmentId, profileId, effectiveStart, pattern, leadDays) {
      const stored = await this.load();
      const [rotation] = await this.applyRotationPatterns(departmentId, effectiveStart, [{ profileId, pattern }]);
      const before = weeklyLeadPattern(stored.departmentLeadRotations, departmentId, effectiveStart);
      const after = applyExplicitLeadDays(before, profileId, leadDays);
      const existing = stored.departmentLeadRotations.find(item => item.departmentId === departmentId && item.effectiveStart === effectiveStart);
      return { rotation, leadRotation: before.some((id, day) => id !== after[day])
        ? { id: existing?.id || crypto.randomUUID(), departmentId, effectiveStart, pattern: after } : null };
    },
    async resetPersonRotation() {},
    async saveRotationDrafts(departmentId, changes) {
      const before = await this.load();
      for (const item of changes) {
        if(item.expectedRanges&&JSON.stringify(item.expectedRanges)!==JSON.stringify(rotationRangeSnapshot(before.rotationRanges,item.profileId)))throw new Error('Saved rotation ranges changed. Reload and review before saving.');
        const future = rotationFutureVersions(before, departmentId, item);
        if ((future.rotations.length || future.leads.length) && !["keep", "replace"].includes(item.futurePolicy)) throw new Error("Later versions exist. Review their dates before saving.");
        if (item.expectedFuture && JSON.stringify(future) !== JSON.stringify(item.expectedFuture)) throw new Error("Later versions changed. Reload and review the dates again.");
      }
      const after = applyRotationDrafts(before, departmentId, changes);
      after.rotationRanges.forEach(row=>{if(row.id.startsWith('draft-range:'))row.id=crypto.randomUUID();});
      after.rotationVersions.forEach(row => { if (row.id.startsWith("draft:")) row.id = crypto.randomUUID(); });
      after.departmentLeadRotations.forEach(row => { if (row.id.startsWith("draft-lead:")) row.id = crypto.randomUUID(); });
      return { rotationRanges:after.rotationRanges,removedRotationIds: before.rotationVersions.filter(row => !after.rotationVersions.some(saved => saved.id === row.id)).map(row => row.id),
        rotations: after.rotationVersions.filter(row => changes.some(item => item.profileId === row.profileId && item.effectiveStart === row.effectiveStart && item.action !== "reset")),
        resetProfileIds: changes.filter(item => item.action === "reset").map(item => item.profileId),
        leadDepartmentIds:[...new Set(changes.map(r=>r.leadDepartmentId||departmentId))],leadRotations: after.departmentLeadRotations };
    },
    async applyRotationPatterns(departmentId, effectiveStart, patterns) {
      const stored = await this.load();
      return patterns.map((item) => ({
        id: stored.rotationVersions.find((rotation) => rotation.profileId === item.profileId && rotation.effectiveStart === effectiveStart)?.id || crypto.randomUUID(),
        profileId: item.profileId,
        effectiveStart,
        pattern: [...item.pattern]
      }));
    },
    async saveDepartmentRotations(departmentId, effectiveStart, patterns) {
      return patterns.map((item) => ({
        id: crypto.randomUUID ? crypto.randomUUID() : `rot-${Math.random().toString(36).slice(2, 8)}`,
        profileId: item.profileId,
        effectiveStart,
        pattern: [...item.pattern]
      }));
    },
    async upsertStatus() {},
    async uploadProfilePhoto(profileId, file, dataUrl) {
      return { reference: dataUrl, url: dataUrl };
    },
    async uploadOnboardingPhoto(userId, file, dataUrl) {
      return { reference: dataUrl, url: dataUrl };
    },
    async deleteProfilePhoto() {},
    async deleteOnboardingPhoto() {},
    async saveMyOnboarding() {},
    async approveOnboarding() {},
    async insertAudit() {}
  };
}

function createRemoteStore(client) {
  return {
    mode: "supabase",
    async timeOffCommand(action,input) { return this.client.rpc("time_off_command",{p_action:action,p_input:input}); },
    async getAnalytics({year,departmentId,directOnly}) {
      return client.rpc("get_schedule_analytics",{p_year:year,p_department_id:departmentId||null,p_direct_only:Boolean(directOnly)});
    },
    client,
    passwordRecovery: client.getPasswordRecovery(),
    oauthCallback: client.getOAuthCallback(),
    session: null,
    onboardingSubmission: null,
    prelaunchRestricted: false,
    async load() {
      this.session = client.getSession();
      this.onboardingSubmission = null;
      this.prelaunchRestricted = false;
      if (this.passwordRecovery?.status === "error" || this.session?.recovery_pending) return emptyState();
      if (!this.session) return emptyState();

      if (appConfig.prelaunchMode) {
        const role = await client.rpc("current_role");
        if (role !== "admin") {
          this.prelaunchRestricted = true;
          this.onboardingSubmission = await hydrateOnboardingPhoto(
            client,
            normalizeOnboardingSubmission(await client.rpc("get_my_profile_onboarding"))
          );
          return emptyState();
        }
      }

      await claimProfileForSession(client, this.session);
      return loadRemoteState(client, this.session);
    },
    async persist() {},
    async reset() {
      client.clearSession();
    },
    async signIn(email, password) {
      const data = await client.signIn(email, password);
      client.setSession(data);
      this.session = client.getSession();
      return data;
    },
    async signInWithGoogle(redirectTo) {
      client.signInWithOAuth("google", redirectTo);
    },
    async signUp(email, password) {
      const data = await client.signUp(email, password);
      if (data.access_token) client.setSession(data);
      this.session = client.getSession();
      return data;
    },
    async requestPasswordReset(email, redirectTo) {
      return client.requestPasswordReset(email, redirectTo);
    },
    async completePasswordRecovery(password) {
      await client.updatePassword(password);
      client.clearSession();
      this.passwordRecovery = null;
      this.session = null;
    },
    async cancelPasswordRecovery() {
      client.clearSession();
      this.passwordRecovery = null;
      this.session = null;
    },
    async signOut() {
      client.clearSession();
      this.session = null;
      this.onboardingSubmission = null;
      this.prelaunchRestricted = false;
    },
    async createProfile(profile, schedulePlacement) {
      const rpc="create_admin_profile_details";
      const row=await client.rpc(rpc,{p_profile_id:profile.id,p_email:profile.email,p_full_name:profile.name,
        p_seniority_level:profile.seniorityLevel,p_department_ids:profile.departmentIds||[],p_photo_url:profile.photoRef||profile.photo||null,
        p_yearly_vacation_days:profile.yearlyVacationDays,p_remaining_vacation_days:profile.remainingVacationDays,
        p_schedule_department_id:schedulePlacement===undefined ? profile.scheduleGroupDepartmentId || null : schedulePlacement,
        p_based_in:profile.basedIn,p_carried_days:profile.annualCarriedDays || 0});
      return row?{...fromDbProfile(row),departmentIds:profile.departmentIds||[]}:null;
    },
    async updateProfile(profile, schedulePlacement) {
      const rpc="save_admin_profile_details";
      const row = await client.rpc(rpc, {
        p_profile_id: profile.id,
        p_employee_code: profile.employeeId,
        p_email: profile.email,
        p_full_name: profile.name,
        p_title: profile.title,
        p_seniority_level: profile.seniorityLevel || "artist",
        p_department_ids: profile.departmentIds || [],
        p_photo_url: profile.photoRef || profile.photo || null,
        p_yearly_vacation_days: profile.yearlyVacationDays,
        p_remaining_vacation_days: profile.remainingVacationDays,
        p_user_id: profile.userId || null,
        p_expected_balance_year: profile.expectedAnnualYear ?? profile.annualBalanceYear,
        p_expected_allowance: profile.expectedAnnualAllowance ?? profile.yearlyVacationDays,
        p_expected_remaining: profile.expectedAnnualRemaining ?? profile.remainingVacationDays,
        p_schedule_department_id:schedulePlacement===undefined ? profile.scheduleGroupDepartmentId || null : schedulePlacement,
        p_based_in:profile.basedIn,p_carried_days:profile.annualCarriedDays || 0,p_expected_carried:profile.expectedAnnualCarried ?? 0
      });
      return row ? fromDbProfile(row) : null;
    },
    async updateOwnProfile(profile) {
      await client.rpc("update_own_profile", {
        p_profile_id: profile.id,
        p_full_name: profile.name,
        p_photo_url: profile.photoRef || profile.photo || null
      });
    },
    async updateProfileHierarchy(profile) {
      const row=await client.rpc("update_profile_hierarchy", {
        p_profile_id: profile.id,
        p_seniority_level: profile.seniorityLevel
      });
      return row?fromDbProfile(row):null;
    },
    async updateProfileStructure(profile,editOwnIdentity=false,schedulePlacement) {
      const rpc=schedulePlacement===undefined?"save_managed_profile_structure":"save_managed_profile_with_schedule_placement";
      const result=await client.rpc(rpc,{p_profile_id:profile.id,p_seniority_level:profile.seniorityLevel,
        p_department_ids:profile.departmentIds||[],p_full_name:editOwnIdentity?profile.name:null,p_photo_url:editOwnIdentity?profile.photoRef||profile.photo||null:null,
        ...(schedulePlacement===undefined?{}:{p_schedule_department_id:schedulePlacement})});
      const mapped=fromDbProfile(result.profile);
      mapped.departmentIds=result.department_ids||[];
      mapped.structurePermissions={teams:result.can_edit_teams,position:result.can_edit_position};
      return mapped;
    },
    async addProfileToDepartment(profileId, departmentId) {
      const row=await client.rpc("add_profile_to_department", {
        p_profile_id: profileId,
        p_department_id: departmentId
      });
      return row?fromDbProfile(row):null;
    },
    async removeProfileFromDepartment(profileId, departmentId) {
      const row=await client.rpc("remove_profile_from_department", {
        p_profile_id: profileId,
        p_department_id: departmentId
      });
      return row?fromDbProfile(row):null;
    },
    async setProfileDepartments(profile) {
      await saveProfileMemberships(client, profile);
    },
    async upsertUserRole(userRole) {
      await client.rpc("set_user_access_role", {
        p_user_id: userRole.userId,
        p_role: userRole.role
      });
    },
    async unlinkProfileAccount(profile) {
      await client.rpc("unlink_profile_account", { p_profile_id: profile.id });
    },
    async deleteProfile(profile) {
      try {
        await client.rpc("delete_admin_profile", { p_profile_id: profile.id });
      } catch (error) {
        if (!/schema cache|Could not find the function|delete_admin_profile/i.test(error.message || "")) throw error;
        if (profile.userId) await client.delete("user_roles", `user_id=eq.${profile.userId}`);
        await client.delete("employee_profiles", `id=eq.${profile.id}`);
      }
    },
    async upsertDepartment(department) {
      await client.upsert("departments", toDbDepartment(department), "id");
    },
    async deleteDepartment(department) {
      await client.delete("departments", `id=eq.${department.id}`);
    },
    async upsertScheduleOverride(override) {
      await client.upsert("schedule_overrides", toDbOverride(override), "profile_id,shift_date");
    },
    async saveDailyChanges(changes) { return client.rpc("save_daily_schedule_changes",{p_changes:changes}); },
    async confirmLowDay({ profileId, date, statusId, note }) {
      const result = await client.rpc("confirm_low_day_work", {
        p_profile: profileId, p_date: date, p_status: statusId, p_note: note
      });
      return fromDbLowDayResult(result);
    },
    async bookLowDay(creditId, date) {
      return fromDbLowDayResult(await client.rpc("book_low_day", { p_credit: creditId, p_date: date }));
    },
    async savePublicHoliday(holiday, remove) {
      const calendar = await client.rpc("save_country_public_holiday", {
        p_id: holiday.id || null, p_date: holiday.date || null, p_name: holiday.name || null,
        p_department_ids: holiday.departmentIds || [], p_day_off: holiday.dayOff ?? null, p_delete: remove, p_countries:holiday.eligibleCountries || ["KSA","UAE","EGY"]
      });
      return fromDbLowDayCalendar(calendar, true);
    },
    async saveHolidaySelection({ batchId, name, cells, days, profileIds, eligibleCountries }, remove) {
      const calendar = await client.rpc("save_country_scheduler_holiday", {
        p_batch: batchId || null, p_name: name || null, p_delete: remove,
        p_cells: cells.map(({ profileId, date }) => ({ profile_id: profileId, day: date })),
        p_days:days,p_profile_ids:profileIds,p_countries:eligibleCountries || ["KSA","UAE","EGY"]
      });
      return fromDbLowDayCalendar(calendar, true);
    },
    async saveStaffingRules(departmentId,rules){return client.rpc("save_department_shift_staffing",{p_department:departmentId,p_rules:rules});},
    async saveLowDayExpiry(days) {
      return await client.rpc("save_low_day_expiry", { p_days: days });
    },
    async clearWorkedDay({ profileId, workedDate }) {
      return fromDbLowDayResult(await client.rpc("clear_low_day_work", { p_profile: profileId, p_date: workedDate }));
    },
    async loadLowDayCalendar(admin) {
      return fromDbLowDayCalendar(await client.rpc("get_low_day_calendar"), admin);
    },
    async loadSchedulerTools() {
      return await readSchedulerTools(client);
    },
    async saveScheduleEvent(event, remove) {
      const result = await client.rpc("save_schedule_event", {
        p_id: event.id || null, p_title: event.title || null, p_start: event.startsOn || null,
        p_end: event.endsOn || null, p_department_ids: event.departmentIds || [], p_delete: remove
      });
      return fromDbSchedulerTools(result);
    },
    async deleteScheduleOverride(override) {
      await client.delete("schedule_overrides", `profile_id=eq.${override.profileId}&shift_date=eq.${override.date}`);
    },
    async createVacationRequest(request) {
      await client.insert("vacation_requests", toDbVacationRequest(request));
    },
    async updateVacationDecision(request, profile, overrides) {
      await client.rpc("decide_vacation_request", { p_request_id: request.id, p_decision: request.status });
    },
    async addSpecialLeaveType(label) {
      return fromDbSpecialTypeResult(await client.rpc("add_special_leave_type",{p_label:label}));
    },
    async removeSpecialLeaveType(id) {
      return fromDbSpecialTypeResult(await client.rpc("remove_special_leave_type",{p_type:id}));
    },
    async submitSpecialLeave(input) {
      return fromDbSpecialResult(await client.rpc("submit_special_leave_request",{p_profile:input.profileId,p_type:input.typeId,p_start:input.startDate,p_end:input.endDate,p_note:input.note}));
    },
    async decideSpecialLeave(requestId,decision) {
      return fromDbSpecialResult(await client.rpc("decide_special_leave_request",{p_request:requestId,p_decision:decision}));
    },
    async saveDailyLeadAssignments(rows) {
      const result=await client.rpc("save_daily_lead_assignments",{p_rows:rows});
      return result.leads.map(fromDbLead);
    },
    async upsertDailyLead(lead) {
      await client.upsert("department_daily_leads", toDbLead(lead), "department_id,lead_date");
    },
    async deleteDailyLead(lead) {
      await client.delete("department_daily_leads", `department_id=eq.${lead.departmentId}&lead_date=eq.${lead.date}`);
    },
    async upsertDepartmentLeadRotation(rotation) {
      await client.upsert("department_lead_rotation_versions", toDbLeadRotation(rotation), "department_id,effective_start");
    },
    async upsertRotation(rotation) {
      await client.upsert("rotation_versions", toDbRotation(rotation), "id");
    },
    async savePersonRotation(departmentId, profileId, effectiveStart, pattern, leadDays) {
      const result = await client.rpc("save_person_rotation", {
        p_department_id: departmentId, p_profile_id: profileId, p_effective_start: effectiveStart,
        p_pattern: pattern, p_lead_days: leadDays
      });
      return { rotation: fromDbRotation(result.rotation),
        leadRotation: result.lead_rotation ? fromDbLeadRotation(result.lead_rotation) : null };
    },
    async resetPersonRotation(profileId) {
      return client.rpc("reset_person_rotation", { p_profile_id: profileId });
    },
    async saveRotationDrafts(departmentId, changes,options={}) {
      const ranged=options.rangesEnabled||changes.some(r=>r.effectiveEnd||r.alsoRange||r.sourceRangeId||r.applyPrimary===false);
      const result = await client.rpc(options.teamScopes?"save_scoped_rotation_drafts":ranged?"save_bounded_rotation_drafts":"save_reviewed_rotation_drafts", { p_department_id: departmentId, p_changes: changes });
      return { rotations: result.rotations.map(fromDbRotation), leadRotations: result.lead_rotations.map(fromDbLeadRotation),
        leadDepartmentIds:result.lead_department_ids,rotationRanges:result.rangeState?.ranges,inheritedLeadRotations:result.rangeState?.inheritedLeads,resetProfileIds: result.reset_profile_ids, removedRotationIds: result.removed_rotation_ids || [] };
    },
    async removeRotationRange(range) { return client.rpc('remove_rotation_range',{p_id:range.id,p_revision:range.revision}); },
    async applyRotationPatterns(departmentId, effectiveStart, patterns) {
      const rows = await client.rpc("apply_rotation_patterns", {
        p_department_id: departmentId,
        p_effective_start: effectiveStart,
        p_patterns_json: patterns
      });
      return rows.map(fromDbRotation);
    },
    async saveDepartmentRotations(departmentId, effectiveStart, patterns) {
      const rows = await client.rpc("save_department_rotation_versions", {
        p_department_id: departmentId,
        p_effective_start: effectiveStart,
        p_patterns_json: patterns
      });
      return rows.map(fromDbRotation);
    },
    async upsertStatus(status) {
      await client.upsert("shift_statuses", toDbStatus(status), "id");
    },
    async uploadProfilePhoto(profileId, file) {
      const extension = photoExtension(file.type);
      const path = `${profileId}/${crypto.randomUUID()}.${extension}`;
      await client.uploadObject("profile-photos", path, file);
      try {
        const url = await client.signObject("profile-photos", path, 3600);
        return { reference: `${profilePhotoPrefix}${path}`, url };
      } catch (error) {
        await client.deleteObject("profile-photos", path).catch(() => {});
        throw error;
      }
    },
    async deleteProfilePhoto(reference) {
      const stored = storagePhotoReference(reference);
      if (stored) await client.deleteObject(stored.bucket, stored.path);
    },
    async uploadOnboardingPhoto(userId, file) {
      const extension = photoExtension(file.type);
      const path = `${userId}/${crypto.randomUUID()}.${extension}`;
      await client.uploadObject("profile-onboarding-photos", path, file);
      try {
        const url = await client.signObject("profile-onboarding-photos", path, 3600);
        return { reference: `${onboardingPhotoPrefix}${path}`, url };
      } catch (error) {
        await client.deleteObject("profile-onboarding-photos", path).catch(() => {});
        throw error;
      }
    },
    async deleteOnboardingPhoto(reference) {
      const stored = storagePhotoReference(reference);
      if (stored?.bucket === "profile-onboarding-photos") await client.deleteObject(stored.bucket, stored.path);
    },
    async saveMyOnboarding(fullName, photoReference) {
      const result = normalizeOnboardingSubmission(await client.rpc("save_my_profile_onboarding", {
        p_full_name: fullName,
        p_photo_url: photoReference || null
      }));
      this.onboardingSubmission = await hydrateOnboardingPhoto(client, result);
      return this.onboardingSubmission;
    },
    async approveOnboarding(userId, profileId = null) {
      const row = await client.rpc("approve_profile_onboarding", {
        p_user_id: userId,
        p_profile_id: profileId || null
      });
      return row ? fromDbProfile(Array.isArray(row) ? row[0] : row) : null;
    },
    async insertAudit(entry) {
      await client.insert("audit_log", toDbAudit(entry));
    }
  };
}

function createRestClient() {
  const sessionKey = "sport360-supabase-session";
  const oauthStateKey = "sport360-oauth-provider";
  const baseUrl = supabaseConfig.url.replace(/\/$/, "");
  let oauthCallback = captureOAuthCallback();
  const passwordRecovery = oauthCallback ? null : capturePasswordRecovery();

  function getSession() {
    const stored = localStorage.getItem(sessionKey);
    return stored ? JSON.parse(stored) : null;
  }

  async function request(path, options = {}) {
    await refreshIfNeeded(path);
    const session = getSession();
    const headers = {
      apikey: supabaseConfig.anonKey,
      "Content-Type": "application/json",
      ...options.headers
    };
    headers.Authorization = `Bearer ${session?.access_token || supabaseConfig.anonKey}`;

    try {
      return await fetchJson(path, options, headers);
    } catch (error) {
      if (error?.message === "Failed to fetch") {
        throw new Error("Supabase did not respond to this request. Try again. If it keeps happening, check your network, DNS, browser privacy settings, and the configured Supabase project URL.");
      }
      throw error;
    }
  }

  async function fetchJson(path, options, headers, retrying = false) {
    const response = await fetch(`${baseUrl}${path}`, { ...options, headers });
    const text = await response.text();
    const body = text ? JSON.parse(text) : null;
    if (!response.ok) {
      const message = normalizeSupabaseMessage(body?.msg || body?.message || body?.error_description || body?.hint || `Supabase request failed (${response.status})`);
      if (!retrying && response.status === 401 && /jwt expired/i.test(message)) {
        await refreshSession();
        const session = getSession();
        return fetchJson(path, options, { ...headers, Authorization: `Bearer ${session?.access_token || supabaseConfig.anonKey}` }, true);
      }
      if (response.status === 401) {
        clearStoredSession();
      }
      throw new Error(message);
    }
    return body;
  }

  async function refreshIfNeeded(path) {
    if (path.includes("/auth/v1/token") || path.includes("/auth/v1/signup")) return;
    const session = getSession();
    if (!session?.refresh_token || !session.expires_at) return;
    if (Date.now() < session.expires_at - 60000) return;
    await refreshSession();
  }

  async function refreshSession() {
    const session = getSession();
    if (!session?.refresh_token) {
      clearStoredSession();
      throw new Error("Session expired. Please sign in again.");
    }

    const response = await fetch(`${baseUrl}/auth/v1/token?grant_type=refresh_token`, {
      method: "POST",
      headers: {
        apikey: supabaseConfig.anonKey,
        Authorization: `Bearer ${supabaseConfig.anonKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ refresh_token: session.refresh_token })
    });
    const text = await response.text();
    const body = text ? JSON.parse(text) : null;
    if (!response.ok) {
      clearStoredSession();
      throw new Error(body?.msg || body?.message || body?.error_description || "Session expired. Please sign in again.");
    }
    storeSession(body, { recoveryPending: session.recovery_pending });
  }

  function storeSession(data, options = {}) {
    const user = data.user || data.session?.user;
    const accessToken = data.access_token || data.session?.access_token;
    const refreshToken = data.refresh_token || data.session?.refresh_token;
    const expiresIn = data.expires_in || data.session?.expires_in || 3600;
    if (!accessToken) return;
    localStorage.setItem(sessionKey, JSON.stringify({
      access_token: accessToken,
      refresh_token: refreshToken,
      expires_at: Date.now() + expiresIn * 1000,
      user,
      recovery_pending: Boolean(options.recoveryPending)
    }));
  }

  function clearStoredSession() {
    localStorage.removeItem(sessionKey);
  }

  function captureOAuthCallback() {
    const provider = sessionStorage.getItem(oauthStateKey);
    if (!provider) return null;
    const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
    const hasCallback = hash.has("access_token") || hash.has("error") || hash.has("error_code") || hash.has("error_description");
    if (!hasCallback) {
      sessionStorage.removeItem(oauthStateKey);
      return null;
    }

    sessionStorage.removeItem(oauthStateKey);
    history.replaceState({}, document.title, `${location.pathname}${location.search}`);
    const errorDescription = hash.get("error_description") || hash.get("error");
    if (errorDescription || !hash.get("access_token")) {
      clearStoredSession();
      return {
        status: "error",
        provider,
        message: provider === "google"
          ? "Google sign-in was not completed. Try again or use your email and password."
          : "Social sign-in was not completed. Try again."
      };
    }

    storeSession({
      access_token: hash.get("access_token"),
      refresh_token: hash.get("refresh_token"),
      expires_in: Number(hash.get("expires_in")) || 3600
    });
    return { status: "ready", provider };
  }

  async function completeOAuthCallback() {
    if (oauthCallback?.status !== "ready") return;
    try {
      const user = await request("/auth/v1/user", { method: "GET" });
      const session = getSession();
      const remainingSeconds = Math.max(1, Math.round((session.expires_at - Date.now()) / 1000));
      storeSession({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
        expires_in: remainingSeconds,
        user
      });
    } catch {
      clearStoredSession();
      oauthCallback = {
        status: "error",
        provider: oauthCallback.provider,
        message: "Google sign-in could not be completed. Try again or use your email and password."
      };
    }
  }

  function signInWithOAuth(provider, redirectTo) {
    sessionStorage.setItem(oauthStateKey, provider);
    const url = new URL(`${baseUrl}/auth/v1/authorize`);
    url.searchParams.set("provider", provider);
    if (redirectTo) url.searchParams.set("redirect_to", redirectTo);
    location.assign(url.toString());
  }

  function capturePasswordRecovery() {
    const hash = new URLSearchParams(location.hash.replace(/^#/, ""));
    const isRecovery = hash.get("type") === "recovery" || hash.has("error_code") || hash.has("error_description");
    if (!isRecovery) {
      const session = getSession();
      return session?.recovery_pending ? { status: "ready" } : null;
    }

    const cleanUrl = `${location.pathname}${location.search}`;
    history.replaceState({}, document.title, cleanUrl);

    const errorDescription = hash.get("error_description");
    if (errorDescription || !hash.get("access_token")) {
      clearStoredSession();
      return {
        status: "error",
        message: "This password recovery link is invalid or has expired. Request a new link and use the latest email."
      };
    }

    storeSession({
      access_token: hash.get("access_token"),
      refresh_token: hash.get("refresh_token"),
      expires_in: Number(hash.get("expires_in")) || 3600
    }, { recoveryPending: true });
    return { status: "ready" };
  }

  return {
    getSession,
    getPasswordRecovery() {
      return passwordRecovery;
    },
    getOAuthCallback() {
      return oauthCallback;
    },
    completeOAuthCallback,
    setSession(data) {
      storeSession(data);
    },
    clearSession() {
      clearStoredSession();
    },
    async signIn(email, password) {
      return request("/auth/v1/token?grant_type=password", {
        method: "POST",
        body: JSON.stringify({ email, password })
      });
    },
    signInWithOAuth,
    async signUp(email, password) {
      return request("/auth/v1/signup", {
        method: "POST",
        body: JSON.stringify({ email, password })
      });
    },
    async requestPasswordReset(email, redirectTo) {
      const redirectQuery = redirectTo ? `?redirect_to=${encodeURIComponent(redirectTo)}` : "";
      return request(`/auth/v1/recover${redirectQuery}`, {
        method: "POST",
        body: JSON.stringify({ email })
      });
    },
    async updatePassword(password) {
      return request("/auth/v1/user", {
        method: "PUT",
        body: JSON.stringify({ password })
      });
    },
    async rpc(name, payload = {}) {
      return request(`/rest/v1/rpc/${name}`, {
        method: "POST",
        headers: { Prefer: "return=representation" },
        body: JSON.stringify(payload)
      });
    },
    async select(table, orderColumn, ascending = true) {
      const direction = ascending ? "asc" : "desc";
      return request(`/rest/v1/${table}?select=*&order=${orderColumn}.${direction}`, {
        headers: { Accept: "application/json" }
      });
    },
    async insert(table, payload) {
      return request(`/rest/v1/${table}`, {
        method: "POST",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify(payload)
      });
    },
    async upsert(table, payload, onConflict) {
      return request(`/rest/v1/${table}?on_conflict=${encodeURIComponent(onConflict)}`, {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify(payload)
      });
    },
    async update(table, filter, payload) {
      return request(`/rest/v1/${table}?${filter}`, {
        method: "PATCH",
        headers: { Prefer: "return=minimal" },
        body: JSON.stringify(payload)
      });
    },
    async delete(table, filter) {
      return request(`/rest/v1/${table}?${filter}`, {
        method: "DELETE",
        headers: { Prefer: "return=minimal" }
      });
    },
    async uploadObject(bucket, objectPath, file) {
      return request(`/storage/v1/object/${bucket}/${encodeObjectPath(objectPath)}`, {
        method: "POST",
        headers: { "Content-Type": file.type, "x-upsert": "false" },
        body: file
      });
    },
    async signObject(bucket, objectPath, expiresIn) {
      const result = await request(`/storage/v1/object/sign/${bucket}/${encodeObjectPath(objectPath)}`, {
        method: "POST",
        body: JSON.stringify({ expiresIn })
      });
      const signedPath = result?.signedURL || result?.signedUrl || result?.signed_url;
      if (!signedPath) throw new Error("Supabase did not return a signed photo URL.");
      if (signedPath.startsWith("http")) return signedPath;
      if (signedPath.startsWith("/storage/v1/")) return `${baseUrl}${signedPath}`;
      return `${baseUrl}/storage/v1${signedPath.startsWith("/") ? signedPath : `/${signedPath}`}`;
    },
    async deleteObject(bucket, objectPath) {
      return request(`/storage/v1/object/${bucket}`, {
        method: "DELETE",
        body: JSON.stringify({ prefixes: [objectPath] })
      });
    }
  };
}

function normalizeSupabaseMessage(message) {
  if (/employee_profile_departments/i.test(message || "")) {
    return "Profile department memberships are not ready in Supabase. Run migration 020_ensure_profile_department_memberships.sql, then reload the app.";
  }
  if (/parent_department_id/i.test(message || "")) {
    return "Sub-departments are not ready in Supabase. Run migration 021_department_parent_structure.sql, then reload the app.";
  }
  return message;
}

async function saveProfileMemberships(client, profile) {
  await client.delete("employee_profile_departments", `profile_id=eq.${profile.id}`);
  const rows = (profile.departmentIds || []).map((departmentId) => ({
    profile_id: profile.id,
    department_id: departmentId
  }));
  if (rows.length) await client.insert("employee_profile_departments", rows);
}

function encodeObjectPath(objectPath) {
  return objectPath.split("/").map(encodeURIComponent).join("/");
}

function photoExtension(contentType) {
  return ({ "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" })[contentType] || "jpg";
}

function storagePhotoReference(reference = "") {
  const match = /^storage:([^/]+)\/(.+)$/.exec(reference);
  return match ? { bucket: match[1], path: match[2] } : null;
}

function storagePhotoPath(reference = "") {
  return storagePhotoReference(reference)?.path || "";
}

function emptyState() {
  return {
    currentUserId: null,
    users: [],
    departments: [],
    profiles: [],
    statuses: [],
    rotationVersions: [],
    scheduleOverrides: [],
    departmentLeads: [],
    departmentLeadRotations: [],
    vacationRequests: [],
    userRoles: [],
    onboardingSubmissions: [],
    auditLog: []
  };
}

async function loadRemoteState(client, session) {
  await client.rpc("refresh_annual_balances");
  const [departments, profiles, profileDepartments, statuses, rotations, overrides, leads, leadRotations, requests, roles, annualBalances, schedulePlacements] = await Promise.all([
    client.select("departments", "created_at"),
    client.select("employee_profiles", "full_name"),
    safeSelect(client, "employee_profile_departments", "profile_id"),
    client.select("shift_statuses", "sort_order"),
    client.select("rotation_versions", "effective_start"),
    client.select("schedule_overrides", "shift_date"),
    client.select("department_daily_leads", "lead_date"),
    safeSelect(client, "department_lead_rotation_versions", "effective_start"),
    client.select("vacation_requests", "requested_at", false),
    client.select("user_roles", "created_at"),
    client.select("annual_balance_years", "balance_year"),
    readSchedulePlacements(client)
  ]);

  const placements = new Map((schedulePlacements?.placements || []).map(({ profileId, departmentId }) => [profileId, departmentId]));
  const displayScopes = new Map((schedulePlacements?.schedulerVisibility || []).map(({profileId,departmentIds})=>[profileId,departmentIds]));
  const mappedProfiles = await Promise.all(profiles.map(async (row) => {
    const profile = fromDbProfile(row);
    profile.scheduleGroupDepartmentId = placements.get(profile.id) || null;
    if(displayScopes.has(profile.id)) profile.scheduleDisplayDepartmentIds=displayScopes.get(profile.id);
    profile.departmentIds = [
      profile.departmentId,
      ...profileDepartments.filter((membership) => membership.profile_id === profile.id).map((membership) => membership.department_id)
    ].filter((departmentId, index, values) => departmentId && values.indexOf(departmentId) === index);
    const storedPhoto = storagePhotoReference(profile.photoRef);
    if (storedPhoto) {
      try {
        profile.photo = await client.signObject(storedPhoto.bucket, storedPhoto.path, 3600);
      } catch {
        profile.photo = "";
      }
    }
    return profile;
  }));
  const currentProfile = mappedProfiles.find((profile) => profile.userId === session.user.id);
  const currentRole = roles.find((role) => role.user_id === session.user.id);
  const lowDaysEnabled = statuses.some((status) => status.id === "low_day");
  const calendar = lowDaysEnabled
    ? fromDbLowDayCalendar(await client.rpc("get_low_day_calendar"), currentRole?.role === "admin")
    : { publicHolidays: [], lowDayCredits: [] };
  const schedulerTools = lowDaysEnabled ? await readSchedulerTools(client) : {};
  const specialLeave = await readSpecialLeave(client);
  const rotationRangeState=await readRotationRanges(client);
  const timeOff=await readTimeOff(client);
  const staffing=await readStaffing(client);
  const specialParents=new Map((timeOff.requests||[]).flatMap(r=>r.days.filter(d=>d.specialRequestId).map(d=>[d.specialRequestId,r.id])));
  for(const request of specialLeave.requests||[])request.timeOffRequestId=specialParents.get(request.id)||null;
  if(currentRole?.role === "lead" && currentProfile?.seniorityLevel === "manager") {
    const permissions=await client.rpc("get_profile_structure_permissions");
    mappedProfiles.forEach(profile=>{const entry=(permissions||[]).find(row=>row.profile_id===profile.id);profile.structurePermissions={teams:entry?.can_edit_teams===true,position:entry?.can_edit_position===true};});
  }
  const auditLog = currentRole?.role === "admin" ? await safeAuditLoad(client) : [];
  const onboardingSubmissions = currentRole?.role === "admin"
    ? await loadOnboardingSubmissions(client)
    : [];

  return {
    currentUserId: session.user.id,
    users: [{ id: session.user.id, email: session.user.email, role: currentRole?.role || "employee", profileId: currentProfile?.id }],
    departments: departments.map(fromDbDepartment),
    userRoles: roles.map(fromDbUserRole),
    onboardingSubmissions,
    profiles: mappedProfiles,
    schedulePlacementEnabled: schedulePlacements?.enabled === true,
    lowDaysEnabled,
    ...calendar,
    ...schedulerTools,
    specialLeave,timeOff,staffing,
    rotationRanges:rotationRangeState.ranges,rotationRangesEnabled:rotationRangeState.enabled,
    rotationTeamScopesEnabled:rotationRangeState.teamScopes===true,inheritedLeadRotations:rotationRangeState.inheritedLeads||[],
    rotationCopyTeamsEnabled:rotationRangeState.copyLeadTeams===true,
    annualBalances: annualBalances.map(row => ({ profileId: row.profile_id, year: row.balance_year, allowance: row.allowance_days, remaining: row.remaining_days, carried: row.carried_days || 0, source: row.source })),
    statuses: statuses.map(fromDbStatus),
    rotationVersions: rotations.map(fromDbRotation),
    scheduleOverrides: overrides.map(fromDbOverride),
    departmentLeads: leads.map(fromDbLead),
    departmentLeadRotations: leadRotations.map(fromDbLeadRotation),
    vacationRequests: requests.map(fromDbVacationRequest),
    auditLog
  };
}

async function safeAuditLoad(client) {
  try {
    const rows = await client.select("audit_log", "created_at", false);
    return rows.map(fromDbAudit);
  } catch {
    return [];
  }
}

async function safeSelect(client, table, orderColumn, ascending = true) {
  try {
    return await client.select(table, orderColumn, ascending);
  } catch {
    return [];
  }
}

async function claimProfileForSession(client, session) {
  if (!session?.user?.email) return;
  await client.rpc("claim_profile_for_current_user");
}

function normalizeOnboardingSubmission(result) {
  const row = Array.isArray(result) ? result[0] : result;
  if (!row?.user_id || !row?.status) return null;
  return {
    userId: row.user_id,
    name: row.full_name || "",
    email: row.email || "",
    photoRef: row.photo_url || "",
    photo: "",
    status: row.status || "",
    linkedProfileId: row.linked_profile_id || null,
    createdAt: row.created_at || "",
    updatedAt: row.updated_at || ""
  };
}

async function hydrateOnboardingPhoto(client, submission) {
  if (!submission) return null;
  const stored = storagePhotoReference(submission.photoRef);
  if (!stored) {
    submission.photo = submission.photoRef;
    return submission;
  }
  try {
    submission.photo = await client.signObject(stored.bucket, stored.path, 3600);
  } catch {
    submission.photo = "";
  }
  return submission;
}

async function loadOnboardingSubmissions(client) {
  try {
    const rows = await client.rpc("list_profile_onboarding");
    return Promise.all((rows || []).map(async (row) => hydrateOnboardingPhoto(client, normalizeOnboardingSubmission(row))));
  } catch (error) {
    if (/schema cache|Could not find the function|list_profile_onboarding/i.test(error.message || "")) return [];
    throw error;
  }
}

function fromDbDepartment(row) {
  return { id: row.id, name: row.name, parentDepartmentId: row.parent_department_id || null, coverageTarget: row.min_available_people ?? 1, isContainer:row.is_container===true };
}

function toDbDepartment(department) {
  return {
    id: department.id,
    name: department.name,
    parent_department_id: department.parentDepartmentId || null,
    min_available_people: department.coverageTarget ?? 1
  };
}

function fromDbProfile(row) {
  const photoRef = row.photo_url || "";
  return {
    id: row.id,
    employeeId: row.employee_code,
    email: row.email,
    name: row.full_name,
    title: row.title,
    seniorityLevel: row.seniority_level || "artist",
    leadEligible: row.is_department_lead === true,
    departmentId: row.department_id,
    departmentIds: row.department_id ? [row.department_id] : [],
    photo: storagePhotoPath(photoRef) ? "" : photoRef,
    photoRef,
    yearlyVacationDays: row.yearly_vacation_days,
    remainingVacationDays: row.remaining_vacation_days,
    annualBalanceYear: row.annual_balance_year ?? annualYear(),
    annualCarriedDays: row.annual_carried_days || 0, basedIn: row.based_in || null,
    userId: row.user_id
  };
}

function toDbProfile(profile) {
  return {
    id: profile.id,
    employee_code: profile.employeeId,
    email: profile.email,
    full_name: profile.name,
    title: profile.title,
    seniority_level: profile.seniorityLevel || "artist",
    is_department_lead: profile.leadEligible === true,
    department_id: profile.departmentId || null,
    photo_url: profile.photoRef || profile.photo || null,
    yearly_vacation_days: profile.yearlyVacationDays,
    remaining_vacation_days: profile.remainingVacationDays,
    user_id: profile.userId
  };
}

function fromDbUserRole(row) {
  return { userId: row.user_id, role: row.role };
}

function toDbUserRole(userRole) {
  return { user_id: userRole.userId, role: userRole.role };
}

function fromDbStatus(row) {
  return { id: row.id, label: row.label, color: row.color, kind: row.kind };
}

function toDbStatus(status) {
  return { id: status.id, label: status.label, color: status.color || "#991b1b", kind: status.kind };
}

function fromDbRotation(row) {
  return { id: row.id, profileId: row.profile_id, effectiveStart: row.effective_start, pattern: row.pattern };
}

function toDbRotation(rotation) {
  return { id: rotation.id, profile_id: rotation.profileId, effective_start: rotation.effectiveStart, pattern: rotation.pattern };
}

function fromDbOverride(row) {
  return { id: row.id, profileId: row.profile_id, date: row.shift_date, statusId: row.status_id, note: row.note || "",
    holidayOverrideBatchId: row.holiday_override_batch_id || null };
}

function fromDbLowDayCredit(row) {
  return { id: row.id, profileId: row.profile_id, workedDate: row.worked_date, dueDate: row.due_date,
    workedStatusId: row.worked_status_id, reason: row.reason, replacementDate: row.replacement_date,
    holidayGrantId:row.holiday_grant_id,holidayBatchId: row.holiday_batch_id, holidayName: row.holiday_name };
}

function fromDbLowDayCalendar(calendar, admin) {
  const publicHolidays = (calendar.holidays || []).map(({ profileIds, ...holiday }) =>
    admin && !holiday.batchId ? holiday : { ...holiday, profileIds });
  return { publicHolidays, holidaySelectionEnabled: calendar.holidaySelectionEnabled === true,
    holidayShiftOverridesEnabled: calendar.holidayShiftOverridesEnabled === true,
    holidayEntitlementsEnabled: calendar.holidayEntitlementsEnabled === true,
    lowDayExpiryDays: calendar.lowDayExpiryDays ?? 30, holidayEntitlements: calendar.holidayEntitlements || [],
    lowDayCredits: (calendar.credits || []).map(fromDbLowDayCredit) };
}

function fromDbSchedulerTools(result) {
  return { eventsEnabled: true, scheduleEvents: result.events || [], managerPreviewProfiles: result.previewProfiles };
}

async function readSchedulerTools(client) {
  try {
    return fromDbSchedulerTools(await client.rpc("get_scheduler_tools"));
  } catch (error) {
    if (/schema cache|could not find the function/i.test(error.message)) return {};
    throw error;
  }
}

async function readSchedulePlacements(client) {
  try {
    return await client.rpc("get_profile_schedule_placements");
  } catch (error) {
    if (/schema cache|could not find the function/i.test(error.message)) return null;
    throw error;
  }
}

async function readRotationRanges(client) {
  try {const result=await client.rpc('get_rotation_ranges');return result?.enabled===true?result:{enabled:false,ranges:[]};}
  catch(error){if(/schema cache|could not find the function/i.test(error.message))return {enabled:false,ranges:[]};throw error;}
}

async function readSpecialLeave(client) {
  try {
    const result=await client.rpc("get_special_leave");
    return result?.catalogVersion===2?result:{enabled:false,types:[],requests:[]};
  } catch(error) {
    if(/schema cache|could not find the function/i.test(error.message))return {enabled:false,types:[],requests:[]};
    throw error;
  }
}

function fromDbSpecialTypeResult(result) {
  return {...result,statuses:(result.statuses||[]).map(fromDbStatus)};
}

function fromDbSpecialResult(result) {
  return {...result,overrides:(result.overrides||[]).map(fromDbOverride)};
}

function fromDbLowDayResult(result) {
  const balance = result.refund?.balance;
  return { workflowChanged:result.timeOffWorkflow===true,credit: result.credit ? fromDbLowDayCredit(result.credit) : null, previousDate: result.previousDate,
    refund: balance ? { request: fromDbVacationRequest(result.refund.request),
      balance: { profileId: balance.profile_id, year: balance.balance_year, allowance: balance.allowance_days,
        remaining: balance.remaining_days, carried:balance.carried_days || 0, source: balance.source } } : null,
    override: result.override?.id ? fromDbOverride(result.override) : null,
    restoredOverride: result.restoredOverride?.id ? fromDbOverride(result.restoredOverride) : null };
}

function toDbOverride(override) {
  return { id: override.id, profile_id: override.profileId, shift_date: override.date, status_id: override.statusId,
    note: override.note || null, ...(Object.hasOwn(override, "holidayOverrideBatchId")
      ? { holiday_override_batch_id: override.holidayOverrideBatchId } : {}) };
}

function fromDbLead(row) {
  return { id: row.id, departmentId: row.department_id, date: row.lead_date, profileId: row.lead_profile_id };
}

function toDbLead(lead) {
  return { id: lead.id, department_id: lead.departmentId, lead_date: lead.date, lead_profile_id: lead.profileId };
}

function fromDbLeadRotation(row) {
  return {
    id: row.id,
    departmentId: row.department_id,
    effectiveStart: row.effective_start,
    pattern: Array.isArray(row.pattern) ? row.pattern : []
  };
}

function toDbLeadRotation(rotation) {
  return {
    id: rotation.id,
    department_id: rotation.departmentId,
    effective_start: rotation.effectiveStart,
    pattern: rotation.pattern
  };
}

function fromDbVacationRequest(row) {
  return {
    id: row.id,
    profileId: row.profile_id,
    startDate: row.start_date,
    endDate: row.end_date,
    reason: row.reason || "",
    status: row.status,timeOffRequestId:row.time_off_request_id || null,
    requestedAt: row.requested_at,
    decidedBy: row.decided_by,
    decidedAt: row.decided_at,
    deductedDays: row.deducted_days,
    deductedDaysByYear: row.deducted_days_by_year || {}, chargeYear:row.charge_year
  };
}

function toDbVacationRequest(request) {
  return {
    id: request.id,
    profile_id: request.profileId,
    start_date: request.startDate,
    end_date: request.endDate,
    reason: request.reason || null,
    status: request.status,
    requested_at: request.requestedAt,
    decided_by: request.decidedBy,
    decided_at: request.decidedAt,
    deducted_days: request.deductedDays, charge_year:request.chargeYear ?? null
  };
}

function toDbVacationDecision(request) {
  return {
    status: request.status,
    decided_by: request.decidedBy,
    decided_at: request.decidedAt,
    deducted_days: request.deductedDays, charge_year:request.chargeYear ?? null
  };
}

function toDbAudit(entry) {
  return {
    id: entry.id,
    actor_id: entry.actorId,
    action: entry.action,
    entity_type: entry.entityType,
    entity_id: entry.entityId,
    detail: { message: entry.detail },
    created_at: entry.createdAt
  };
}

function fromDbAudit(row) {
  return {
    id: row.id,
    actorId: row.actor_id,
    action: row.action,
    entityType: row.entity_type,
    entityId: row.entity_id,
    detail: row.detail?.message || "",
    createdAt: row.created_at
  };
}

async function readTimeOff(client){
 try{return await client.rpc('get_time_off_workflow');}
 catch(error){if(/schema cache|could not find the function/i.test(error.message))return {enabled:false};throw error;}
}

async function readStaffing(client){
 try{return await client.rpc('get_department_shift_staffing');}
 catch(error){if(/schema cache|could not find the function/i.test(error.message))return {enabled:false,rules:[]};throw error;}
}
