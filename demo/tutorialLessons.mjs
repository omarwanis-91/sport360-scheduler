import {updateTimeOffChapters} from './tutorialTimeOff.mjs?v=manager-tutorial-v3';
export { preparePractice } from "./tutorialScenarios.mjs?v=manager-tutorial-v3";

export function buildTutorialChapters(context, bridge) {
  const c = context || {
    teamId: "", teamName: "your team", teamIds: ["", ""], actorId: "", actorName: "your manager",
    employeeId: "", employeeName: "your teammate", alternateId: "", alternateName: "another teammate",
    today: "", date: "", end: "", later: "", nextDate: "", expiryDays: 30
  };
  const state = () => bridge.state();
  const ui = () => bridge.ui();
  const query = (selector) => document.querySelector(selector);
  const val = (selector) => query(selector)?.value;
  const drawer = (type) => ui().drawer?.type === type;
  const navigate = (view, extra = {}) => bridge.navigate(view, {
    selectedDepartmentId: c.teamId, startDate: c.date, calendarMonth: c.date.slice(0, 7), ...extra
  });
  const cell = (person = c.employeeId, date = c.date) => `.schedule-grid .shift-cell[data-profile-id="${person}"][data-date="${date}"]`;
  const rotation = (person = c.employeeId) => `.rotation-cell[data-profile-id="${person}"][data-weekday="0"]`;
  const person = (personId = c.employeeId) => `[data-open-drawer="person"][data-profile-id="${personId}"]`;
  const override = (date = c.date, personId = c.employeeId) =>
    state().scheduleOverrides.find((row) => row.profileId === personId && row.date === date);
  const request = () => state().vacationRequests.find((row) => row.id === "tutorial-request");
  const credit = () => state().lowDayCredits.find((row) => row.profileId === c.employeeId && row.workedDate === c.today);
  const surroundingContext = new Set([
    ".app-notice.success", ".rotation-save-status", ".analytics-controls", ".profile-role-field",
    "#profile-title-preview", ".role-preview-banner", ".tutorial-practice-banner", ".pattern-slots"
  ]);
  const read = (target, title, text, enter) => ({
    target, title, text, kind: "observe", action: { type: "next" }, enter,
    emphasis: surroundingContext.has(target) || target.includes(".schedule-grid") || target.includes(".schedule-events-cell")
      ? "focus" : "spotlight"
  });
  const click = (target, title, text, done, enter) => ({
    target, title, text, done, enter, action: { type: "click" },
    emphasis: "focus",
    placement: target.startsWith("[data-calendar-") ? "top" : undefined
  });
  const select = (target, value, title, text, done) => ({
    target, title, text, event: "change", action: { type: "select", value }, emphasis: "focus",
    done: done || (() => val(target) === value)
  });
  const fill = (target, value, title, text) => ({
    target, title, text, event: "input", action: { type: "fill", value },
    emphasis: /startDate|endDate|startsOn|endsOn|effectiveStart|effective-start|schedule-start-date/.test(target) ? "focus" : "spotlight",
    done: () => val(target) === value
  });
  const nav = (view, title, text) => click(`.sidebar [data-view="${view}"]`, title, text, () => ui().activeView === view);
  const close = () => click("#close-drawer", "Close the details", "Use the close button to return to the workspace.", () => !ui().drawer);
  const showShift = () => click(cell(), "Open this shift", `Click ${c.employeeName}'s cell to edit this date without changing the repeating week.`, () => drawer("shift"));
  const pickShift = (status, label) => click(`#shift-form .status-choice.${status}`, `Choose ${label}`,
    `Select the ${label} icon as this person's daily exception.`, () => Boolean(query(`#shift-form input[value="${status}"]:checked`)));
  const saveShift = (status) => click("#shift-form button.primary", "Save the daily change",
    "Save applies to this person and the chosen date range.", () => override()?.statusId === status);
  const showRequest = () => click('[data-request-id="tutorial-request"]', "Review the prepared request",
    "Open the request to review dates, Annual balance, team coverage, and events.", () => drawer("request-detail"));
  const approve = () => click('[data-approve-request="tutorial-request"]', "Approve and deduct",
    "Approval deducts eligible working days and writes Annual shifts. Weekend and already unavailable days are excluded.", () => request()?.status === "approved");
  const openPerson = () => click(person(), "Open your teammate",
    `Inspect ${c.employeeName}'s details and calendar.`, () => drawer("person"));
  const openProfile = () => click(`[data-open-drawer="profile"][data-profile-id="${c.employeeId}"]`,
    "Edit the profile", "Managers with Lead access can manage team structure within their scope.", () => drawer("profile"));
  const openRotation = () => click(rotation(), "Open the weekly pattern",
    `Open ${c.employeeName}'s Monday cell. A rotation is a repeating pattern with an effective date.`, () => drawer("rotation-detail"));
  const nightMonday = () => click('[data-pattern-day="0"][data-pattern-status="night"]', "Set Monday to Night",
    "Select the moon icon. The grid previews this edit before you commit.", () => ui().drawer?.patternDraft?.[0] === "night");
  const rotationDone = () => click("#rotation-done", "Return to the board",
    "Done closes the editor. Save Changes above the grid commits the department's staged edits.", () => !ui().drawer);
  const commitRotation = () => click("#save-rotation-edit", "Save the staged changes",
    "Commit all edited people in this department from their selected effective dates.", () => ui().rotationDrafts.length === 0 || drawer("rotation-future"));
  const openEvents = () => click('[data-open-drawer="events"]', "Open team events",
    "Events appear above people rows and during Annual review.", () => drawer("events"));
  const lesson = (id, title, description, result, view, steps) => ({
    id, title, description, result, setup: () => navigate(view), steps
  });
  const chapters = [
    {
      id: "orientation", level: "Start here", title: "Find your way around",
      description: "Personal schedules, your team scope, and the daily workspace.",
      lessons: [
        lesson("welcome", "Your workspace and personal calendar", "Open pages, inspect a day, and return to the schedule.",
          "You inspected your personal calendar and returned to the team schedule.", "scheduler", [
            read(".sidebar nav", "Meet your workspace", "Use the sidebar to open your calendar, Scheduler, Requests, Team, Rotations, Analytics, and Settings. This practice session uses Manager position with Lead access."),
            nav("me", "Open My Profile", "See your own Annual balance, upcoming shifts, and personal month calendar."),
            read(".personal-profile-hero", "Read your personal summary", "Your photo, department, position and location stay above both tabs."),
            click("#my-profile-leave-tab", "Open Leave & balances", "Days owed, Annual balances, monthly statistics, Special Leave and request history have room here."),
            read(".profile-leave-dashboard", "Review your leave workspace", "Cards keep related numbers close together. Open day details or start a request here."),
            click("#my-profile-schedule-tab", "Return to Schedule", "Upcoming stays beside your personal calendar."),
            click("[data-calendar-next]", "Look at next month", "Use the calendar arrow to browse your schedule."),
            click("[data-calendar-today]", "Return to this month", "Today brings the personal calendar back to the current month."),
            click('.my-shifts [data-open-drawer="calendar-day"]', "Inspect an upcoming day", "Open a day to see its shift and source.", () => drawer("calendar-day")),
            read(".drawer", "Read the details", "Check whether the resolved shift comes from a rotation or a daily change."),
            close(), nav("scheduler", "Return to Scheduler", "Use Scheduler for team planning and one-time daily edits.")
          ]),
        lesson("scope", "Understand Manager and Lead access", "Learn which controls follow team membership and account role.",
          "You identified the team and access boundaries used by managers.", "scheduler", [
            read("#department-select", "Your assigned departments", "A Manager needs Lead access to edit their assigned teams. Department membership controls which teams they can manage."),
            nav("settings", "Open Settings", "Managers use Settings to preview employees from their own teams."),
            read(".manager-preview-form", "Preview your employees", "Choose a shared Employee profile. Changing access roles or adjusting Annual balances requires Admin."),
            nav("team", "Open Team", "Team combines department structure, the directory, and alerts."),
            read(".team-tabs", "Three team views", "Hierarchy shows positions. Directory opens people. Alerts shows Holiday Days, Low Days and balance warnings.")
          ])
      ]
    },
    {
      id: "scheduler", level: "Everyday planning", title: "Work with the Scheduler",
      description: "Navigate, scan coverage, save exceptions, and assign daily leads.",
      lessons: [
        lesson("scheduler-controls", "Dates, sorting, zoom, and day-off labels", "Use the toolbar to scan your planning range.",
          "You used dates, hierarchy sorting, zoom, and day-off display controls.", "scheduler", [
            select("#scheduler-sort", "position-desc", "Sort by position", "Choose Position ↓ to order people by their position in the team hierarchy."),
            fill("#schedule-start-date", c.date, "Jump to a date", `Set the start to ${c.date}, then leave the field to apply it.`),
            click("#zoom-out-range", "Show more days", "Zoom out widens the planning range."),
            click("#zoom-in-range", "Show larger days", "Zoom in gives each date more room."),
            click("#toggle-day-off-type", "Hide day-off labels", "The hatch background and left stroke remain visible. Tile widths and alignment stay unchanged.", () => ui().hideDayOffTypes),
            click("#toggle-day-off-type", "Restore day-off labels", "Show the text and icons when you need to identify the type of leave.", () => !ui().hideDayOffTypes),
            click("#toggle-override-effects", "Hide override effects", "Only the red outline and dot disappear. The saved shift stays active.", () => ui().hideOverrideEffects),
            click("#toggle-override-effects", "Restore override effects", "The open eye means effects are visible again.", () => !ui().hideOverrideEffects),
            click("#month-start-range", "Snap to Month Start", "This button puts the first day of the displayed month at the start."),
            click("#today-range", "Return to Today", "Today returns to the current date.")
          ]),
        lesson("scheduler-shift", "Save and clear a daily change", "Change one date, add a note, then restore its rotation.",
          "You saved a Night override and cleared it to restore the recurring shift.", "scheduler", [
            showShift(), pickShift("night", "Night"),
            fill('#shift-form [name="note"]', "Tutorial daily change", "Add a note", "Enter Tutorial daily change."),
            saveShift("night"),
            read(".app-notice.success", "Check the save", "The success notice confirms the daily edit."),
            showShift(),
            click("#clear-override", "Restore the rotation", "Clear Override removes this date's exception.", () => !override()),
            read(cell(), "Check the board", "The original recurring shift resolves for this date again.")
          ]),
        lesson("scheduler-exceptions", "Record Sick or On Ground across dates", "Use daily exceptions without editing the weekly template.",
          "You saved an On Ground exception across three work days.", "scheduler", [
            showShift(), pickShift("sick", "Sick"),
            read(".shift-status-picker", "Choose the right exception", "Sick means unavailable. On Ground records away work. Both are daily exceptions."),
            pickShift("ground", "On Ground"),
            fill('#shift-form [name="endDate"]', c.end, "Apply a range", `Set Apply to to ${c.end}. This example covers Monday to Wednesday.`),
            saveShift("ground"),
            read(cell(), "Check the saved cell", "This daily change applies only to the selected person across the chosen dates.")
          ]),
        lesson("scheduler-bulk", "Review day coverage and edit staffing", "Review who is available and adjust a person from the coverage view.",
          "You changed one person's shift through the day editor.", "scheduler", [
            click(`[data-open-drawer="coverage"][data-date="${c.date}"]`, "Open a date header", "The date header opens team coverage for that day.", () => drawer("coverage")),
            read(".coverage-group", "Review availability", "Compare available, away, and unavailable people."),
            click('.coverage-person[data-profile-id="' + c.employeeId + '"]', "Open a teammate from coverage", "Inspect this person before adjusting their daily shift.", () => drawer("shift")),
            pickShift("night", "Night"),
            saveShift("night"),
            read(cell(), "Verify the result", "The selected person now has a saved daily change.", () => navigate("scheduler"))
          ]),
        lesson("scheduler-leads", "Assign and reset a daily lead", "Stage a date-specific lead, save it, then use the weekly lead.",
          "You assigned a daily lead and restored the weekly assignment.", "scheduler", [
            click("#toggle-scheduler-edit", "Edit daily leads", "Enter the dedicated lead assignment mode.", () => ui().schedulerEditMode),
            click(`[data-open-drawer="lead"][data-date="${c.date}"]`, "Choose the date", "Open the date to choose an available lead.", () => drawer("lead")),
            click(`[data-lead-pick="${c.employeeId}"][data-date="${c.date}"]`, "Choose the teammate", `Select ${c.employeeName}. Click the working shift; unavailable shifts are dimmed.`),
            click("#lead-form button.primary", "Stage the lead", "Stage Lead previews the change.", () => ui().schedulerLeadDrafts.length > 0),
            click("#save-scheduler-edit", "Commit the lead", "Save applies this date-specific lead.", () => state().departmentLeads.some((row) => row.date === c.date && row.profileId === c.employeeId)),
            click("#toggle-scheduler-edit", "Edit daily leads again", "Return to the lead mode."),
            click(`[data-open-drawer="lead"][data-date="${c.date}"]`, "Reopen the date", "Reset this date to its recurring lead.", () => drawer("lead")),
            click(`[data-lead-weekly="${c.date}"]`, "Use weekly rotation", "Click Weekly rotation above this date."),
            click("#lead-form button.primary", "Stage the reset", "Stage the return to the weekly lead.", () => ui().schedulerLeadDrafts.length > 0),
            click("#save-scheduler-edit", "Save the reset", "The weekly lead resolves for this date again.", () => !state().departmentLeads.some((row) => row.date === c.date && row.departmentId === c.teamId))
          ]),
        lesson("scheduler-lead-away", "Replace a lead after an absence", "Record Sick and respond to the replacement prompt.",
          "You recorded the lead's absence and saved an available replacement.", "scheduler", [
            click(cell(c.actorId), "Open the current lead's day", `Open ${c.actorName}'s cell. The daily lead and underlying shift are separate.`, () => drawer("shift")),
            pickShift("sick", "Sick"),
            click("#shift-form button.primary", "Save the absence", "The application prompts for a replacement when coverage is lost.", () => drawer("lead") && ui().drawer.replacement),
            read("#lead-grid-editor", "This date needs coverage", "Choose an available teammate. Skip for now leaves the gap for later."),
            click(`[data-lead-pick="${c.employeeId}"][data-date="${c.date}"]`, "Select the replacement", `Choose ${c.employeeName}.`),
            click("#lead-form button.primary", "Save the replacement", "The absent person stays Sick and the new lead covers this date.", () => state().departmentLeads.some((row) => row.date === c.date && row.profileId === c.employeeId)),
            read(cell(), "Check the new lead", "The replacement now appears as Lead on the board.")
          ])
      ]
    }
  ];

  chapters.push(
    {
      id: "annual", level: "Decisions and coverage", title: "Handle Annual requests",
      description: "Submit, review, approve, reject, and recognize requests that need a different correction.",
      lessons: [
        lesson("annual-submit", "Submit your own Annual request", "Choose dates and submit your request for approval.",
          "You submitted a pending Annual request for yourself.", "requests", [
            click('[data-open-drawer="request"]', "Start an Annual request", "Managers can request their own Annual. Admin can create a request for another person.", () => drawer("request")),
            read('#request-form [name="profileId"]', "Confirm the employee", "This request is scoped to your signed-in profile."),
            fill('#request-form [name="startDate"]', c.date, "Choose the start", `Use ${c.date}.`),
            fill('#request-form [name="endDate"]', c.end, "Choose the end", `Use ${c.end}. Approval later charges eligible scheduled work days.`),
            fill('#request-form [name="reason"]', "Tutorial Annual request", "Add a reason", "Enter Tutorial Annual request."),
            click("#request-form button.primary", "Submit", "A pending request is saved. Approval changes staffing and the Annual balance.",
              () => state().vacationRequests.some((row) => row.reason === "Tutorial Annual request" && row.status === "pending")),
            read(".request-row", "Find the request", "The request is listed under Pending.")
          ]),
        lesson("annual-approve", "Review and approve team Annual", "Inspect balances, projected shifts, and coverage first.",
          "You approved eligible working days and inspected their saved Annual cells.", "requests", [
            showRequest(),
            read(".approval-balance", "Check the balance impact", "Review the year, saved balance, eligible work days, and balance after approval."),
            read(".leave-team-impact", "Review the team schedule", "The outlined employee row previews Annual. Compare availability with each date's target."),
            read(".impact-list", "Check each date", "Some dates become Annual. Existing days off keep their own status."),
            approve(),
            read(".app-notice.success", "Confirm the decision", "The request is approved and eligible work days are deducted."),
            nav("scheduler", "Check the schedule", "Verify the resulting Annual cells on the team board."),
            read(cell(), "See the recorded Annual", "The green days are linked to the approved request.")
          ]),
        lesson("annual-reject", "Reject a pending request", "Review the impact and decline the request.",
          "You rejected a request and found it in the rejected history.", "requests", [
            showRequest(),
            read(".leave-team-impact", "Review before deciding", "Compare the requested dates with coverage needs."),
            click('[data-reject-request="tutorial-request"]', "Reject the request", "Reject records the decision without deducting Annual.", () => request()?.status === "rejected"),
            click('[data-request-filter="rejected"]', "Open rejected requests", "Use the status filter to find the decision.", () => ui().requestFilter === "rejected"),
            read('[data-request-id="tutorial-request"]', "Inspect the saved decision", "The rejected request remains in its history.")
          ]),
        lesson("annual-balance", "Review a negative Annual balance", "Read the balance impact and team alert.",
          "You reviewed an allowed negative balance and its warning.", "requests", [
            showRequest(),
            read(".approval-balance", "Read the warning", "This prepared request exceeds the employee's saved Annual remainder."),
            read('[data-approve-request="tutorial-request"]', "Negative balances are allowed", "Approval can take Annual below zero. Check the agreement first. A negative balance is flagged in Team Alerts and the full profile; only Admin adjusts the ledger."),
            click('[data-reject-request="tutorial-request"]', "Complete the review", "Reject this prepared request for the exercise.", () => request()?.status === "rejected")
          ]),
        lesson("annual-lead", "Approve a lead's leave and repair coverage", "Skip a prompt, then fill the missing lead from Scheduler.",
          "You approved a lead's leave and repaired the first affected day's coverage.", "requests", [
            showRequest(), approve(),
            read("#lead-grid-editor", "A replacement is needed", "Affected dates appear together. Click an available working shift for each replacement."),
            click("#skip-lead-replacement", "Skip for now", "This postpones the assignment while keeping the approved leave."),
            read(".workspace", "Return to the affected dates", "Continue opens Scheduler at the dates that need coverage.", () => navigate("scheduler")),
            click("#toggle-scheduler-edit", "Edit daily leads", "Use the dedicated lead mode to repair the gap."),
            click(`[data-open-drawer="lead"][data-date="${c.date}"]`, "Open the first affected date", "Choose someone who is available.", () => drawer("lead")),
            click(`[data-lead-pick="${c.employeeId}"][data-date="${c.date}"]`, "Choose a teammate", `Select ${c.employeeName}.`),
            click("#lead-form button.primary", "Stage the assignment", "Prepare this day's coverage.", () => ui().schedulerLeadDrafts.length > 0),
            click("#save-scheduler-edit", "Save the replacement", "Repeat the process for other affected days.", () => state().departmentLeads.some((row) => row.date === c.date && row.profileId === c.employeeId))
          ]),
        lesson("annual-approved", "Inspect approved leave and corrections", "Understand the controls available after approval.",
          "You inspected an approved record and its protected future Annual day.", "requests", [
            click('[data-request-filter="approved"]', "Show approved requests", "Approved requests remain available for inspection.", () => ui().requestFilter === "approved"),
            showRequest(),
            read(".approval-status", "Read the approved record", "Check the dates, status, and charged work days."),
            read(".vacation-approval", "Use the supported correction", "This release has no full request cancellation or date-edit control. Record a worked Annual day through Override day off. Other corrections need Admin review."),
            close(), nav("scheduler", "Find the recorded day", "Inspect the employee's Annual on the schedule."),
            showShift(),
            read(".shift-low-day-context", "Future Annual is protected", "Ordinary shift saving cannot replace future Annual. Worked leave is confirmed on or after its worked date.")
          ])
      ]
    },
    {
      id: "rotations", level: "Recurring planning", title: "Build and revise rotations",
      description: "Stage patterns, reuse weeks, and choose how revisions affect later plans.",
      lessons: [
        lesson("rotation-edit", "Stage and save a weekly pattern", "Edit a weekday and commit the department draft.",
          "You saved a recurring pattern from its chosen effective date.", "rotations", [
            click("#toggle-day-off-type", "Hide rotation day-off labels", "Keep the hatch and left rail. The cells stay editable and their size stays the same.", () => ui().hideDayOffTypes),
            click("#toggle-day-off-type", "Restore rotation labels", "The same eye toggle is available in Scheduler.", () => !ui().hideDayOffTypes),
            fill("#rotation-edit-effective-start", c.date, "Set the effective date", `Use ${c.date}. Earlier versions preserve their history.`),
            openRotation(), nightMonday(),
            read(".rotation-save-status", "The change is staged", "The grid previews edits before they are committed."),
            rotationDone(), commitRotation(),
            read(".rotation-save-status", "Check the commit", "No unsaved changes confirms the new pattern was saved.")
          ]),
        lesson("rotation-weekly-lead", "Set a recurring weekday lead", "Use the Lead star in a weekly template.",
          "You assigned a recurring Monday lead and committed the pattern.", "rotations", [
            openRotation(),
            click('[data-pattern-day="0"][data-pattern-status="lead"]', "Choose Monday's Lead", "Select the star for this person to lead Mondays from the effective date.", () => ui().drawer?.leadDays?.[0] === true),
            read(".pattern-slot", "Keep a working shift underneath", "Lead is a responsibility. The employee retains an underlying working shift."),
            rotationDone(), commitRotation(),
            read(".rotation-grid", "Read the saved week", "The Monday Lead now resolves from the recurring plan.")
          ]),
        lesson("rotation-copy", "Save a preset and copy a week", "Reuse shifts while reviewing the new person's Lead choices.",
          "You saved a preset and committed a copied week for another teammate.", "rotations", [
            openRotation(), nightMonday(),
            fill('#rotation-form [name="presetName"]', "Tutorial week", "Name the preset", "Enter Tutorial week."),
            click("#save-rotation-preset", "Save this preset", "The named preset keeps the week's shift choices for reuse."),
            rotationDone(),
            click(`[data-copy-rotation="${c.employeeId}"]`, "Copy the week", "Copy carries the shifts. Review Lead choices for the receiving person.", () => Boolean(ui().rotationClipboard)),
            click(`[data-paste-rotation="${c.alternateId}"]`, "Paste to a teammate", `Paste the copied week to ${c.alternateName}.`, () => drawer("rotation-detail")),
            read(".pattern-slots", "Review the receiving week", "Check shifts, Lead choices, and the effective date before saving."),
            rotationDone(), commitRotation()
          ]),
        lesson("rotation-discard", "Discard a staged edit", "Undo changes before they reach the saved plan.",
          "You discarded a draft and retained the saved rotation.", "rotations", [
            openRotation(), nightMonday(), rotationDone(),
            click("#discard-rotation-changes", "Discard the changes", "Discard removes this department's staged edits.", () => ui().rotationDrafts.length === 0),
            read(".rotation-save-status", "The draft is cleared", "The saved weekly pattern stays active.")
          ]),
        lesson("rotation-future-keep", "Keep a later planned version", "Review a later saved plan before committing.",
          "You saved an earlier change while keeping the later planned version.", "rotations", [
            fill("#rotation-edit-effective-start", c.date, "Choose the earlier start", `Use ${c.date}. A prepared later version begins on ${c.later}.`),
            openRotation(), nightMonday(), rotationDone(),
            click("#save-rotation-edit", "Review the later version", "Saving asks how the change should interact with later plans.", () => drawer("rotation-future")),
            read(".rotation-future-list", "Inspect the affected dates", "The listed saved versions would take over after the new start."),
            click("#keep-later-rotations", "Keep later versions", "The revised pattern applies until the later saved version takes over.", () => ui().rotationDrafts.length === 0),
            read(".rotation-save-status", "The review is complete", "Both effective dates remain in the schedule.")
          ]),
        lesson("rotation-future-onward", "Apply a revision onward", "Replace later plans for the people you edited.",
          "You reviewed the later plans and applied the revised pattern onward.", "rotations", [
            fill("#rotation-edit-effective-start", c.date, "Choose the start", `Use ${c.date}.`),
            openRotation(), nightMonday(), rotationDone(),
            click("#save-rotation-edit", "Review the later plans", "Check which future plans are affected.", () => drawer("rotation-future")),
            read(".rotation-future-list", "Review the scope", "Apply onward affects the edited people and merges their Lead choices into later team plans."),
            click("#replace-later-rotations", "Apply onward", "Choose this when the revision should continue beyond the later saved version.", () => ui().rotationDrafts.length === 0),
            read(".rotation-save-status", "Confirm the save", "The revision is committed. Correcting a saved date or deleting all versions requires Admin.")
          ])
      ]
    }
  );

  chapters.push(
    {
      id: "team", level: "People and capacity", title: "Manage your team's structure",
      description: "Find profiles, inspect calendars, and manage hierarchy and hybrid appearance.",
      lessons: [
        lesson("team-directory", "Directory and full employee profiles", "Switch views and inspect a person's calendar.",
          "You opened an employee's full profile and browsed their calendar.", "team", [
            click("#team-directory-tab", "Open Directory", "Directory offers several ways to scan the same team.", () => ui().teamTab === "directory"),
            click('[data-people-view="list"]', "Choose the list view", "The list gives each person a compact row.", () => ui().peopleView === "list"),
            openPerson(),
            click(`[data-open-profile-page="${c.employeeId}"]`, "Open Full Profile", "Use the full page for a larger calendar and Annual information.", () => ui().activeView === "profile-page"),
            read(".profile-page-layout", "Read the profile", "Review memberships, position, Annual balance, upcoming shifts, and the personal calendar."),
            click("[data-calendar-next]", "Look at next month", "The calendar belongs to the employee whose profile is open."),
            click("[data-calendar-today]", "Return to this month", "Today returns the employee calendar to the current month.")
          ]),
        lesson("team-position", "Move someone within the hierarchy", "Use the position menu and inspect the automatic title.",
          "You changed an Artist's position and inspected the derived title.", "team", [
            read(".hierarchy-board", "Positions and permissions", "Artist, Lead, and Manager describe position. Lead access is the account permission for managing schedules."),
            select(`[data-hierarchy-level-picker="${c.employeeId}"]`, "lead", "Move this practice Artist to Lead",
              `Change ${c.employeeName}'s position menu to Lead. Dragging the card is also supported.`,
              () => state().profiles.find((row) => row.id === c.employeeId)?.seniorityLevel === "lead"),
            openPerson(), openProfile(),
            read("#profile-title-preview", "Titles follow team and position", "The title is computed from the assigned teams and hierarchy position."),
            read(".profile-role-field", "Role is separate", "A position change does not grant access. Role and manual Annual balances remain Admin controls."),
            click("#cancel-profile-edit", "Close the editor", "Cancel closes this form. The earlier hierarchy move was already saved.", () => !ui().drawer)
          ]),
        lesson("team-hybrid", "Choose a hybrid person's schedule group", "Preserve memberships while changing combined-schedule appearance.",
          "You saved a hybrid display group while retaining both team memberships.", "team", [
            read(".tutorial-practice-banner", "Practise shared-team management", "This exercise gives the practice manager both departments so they can edit a shared person's structure."),
            openPerson(), openProfile(),
            read(".profile-team-choices", "Check both memberships", "The employee belongs to both assignable teams. Video Unit is their parent container."),
            select('#profile-form [name="scheduleGroupDepartmentId"]', c.teamId, "Choose the displayed group",
              `Choose ${c.teamName}. Hybrid remains the default for a shared person.`),
            click("#profile-form button.primary", "Save the grouping", "The combined schedule uses this group while memberships and operational permissions continue to follow both teams.",
              () => state().profiles.find((row) => row.id === c.employeeId)?.scheduleGroupDepartmentId === c.teamId),
            read(".workspace", "The preference is saved", "The grouping applies to combined Scheduler and Rotations views.")
          ])
      ]
    },
    {
      id: "low-days", level: "Replacement days", title: "Earn and use Low Days",
      description: "Record worked days off, book replacements, and review expiry alerts.",
      lessons: [
        lesson("low-earn", "Record a worked day off and book a replacement", "Earn a credit from the actual day cell.",
          "You recorded work on a Weekend and booked its replacement day.", "scheduler", [
            read(".scheduler-toolbar", "Open today's prepared day off", "This employee has a Weekend today. Actual work is confirmed on or after the worked date.", () => navigate("scheduler", { startDate: c.today })),
            click(cell(c.employeeId, c.today), "Open the day off", `Open ${c.employeeName}'s Weekend.`, () => drawer("shift")),
            click('[data-open-drawer="low-day-work"]', "Override day off", "This dedicated workflow records the work and earns one replacement credit.", () => drawer("low-day-work")),
            click("#low-day-work-form .status-choice.night", "Choose Night work", "Use the moon icon for the shift actually worked."),
            read("#low-day-work-form .detail-line:nth-child(4)", "Check the use-by date", `The configured window is ${c.expiryDays} calendar days from the worked date.`),
            click("#low-day-work-form button.primary", "Save the worked day", "The saved shift creates its credit automatically.", () => Boolean(credit())),
            read(".workspace", "Open Team Alerts", "Continue takes you to the employee's replacement credit.", () => navigate("team", { teamTab: "alerts" })),
            click('[data-open-drawer="low-day-book"][data-credit-id]', "Book the credit", "Open the replacement card for the employee.", () => drawer("low-day-book")),
            click(`[data-low-day-date="${c.date}"]`, "Choose an eligible work day", `Pick ${c.date} in the calendar. Dim days are disabled. Earlier dates inside the earned credit window are also allowed.`, () => val('#low-day-book-form [name="date"]') === c.date),
            read("#low-day-coverage", "Review coverage", "Read any staffing warning before saving."),
            click("#low-day-book-form button.primary", "Save the replacement", "The replacement is recorded as its own day off with no Annual deduction.", () => credit()?.replacementDate === c.date)
          ]),
        lesson("low-booking", "Move or cancel a booked replacement", "Choose another eligible date, then release the booking.",
          "You moved a booking and cancelled it while keeping the available credit.", "team", [
            read("#team-alerts-tab", "Open the prepared booking", "Continue opens Team Alerts.", () => navigate("team", { teamTab: "alerts" })),
            click('[data-credit-id="tutorial-credit"]', "Review the booked credit", "Use Review to inspect the existing replacement date.", () => drawer("low-day-book")),
            click(`[data-low-day-date="${c.nextDate}"]`, "Choose another work day", `Pick ${c.nextDate} in the replacement calendar.`, () => val('#low-day-book-form [name="date"]') === c.nextDate),
            click("#low-day-book-form button.primary", "Save the new date", "The earlier date is restored and the new replacement is recorded.", () => credit()?.replacementDate === c.nextDate),
            click('[data-credit-id="tutorial-credit"]', "Review the moved booking", "Reopen the saved replacement card.", () => drawer("low-day-book")),
            click("#cancel-low-day-booking", "Cancel the booking", "Cancel Booking frees the date and leaves the earned credit available.", () => !credit()?.replacementDate),
            read(".replacement-card-grid", "The credit is available", "Book another eligible date before its deadline.")
          ]),
        lesson("low-reverse", "Reverse unused worked-day credit", "Restore the original day off and remove its credit together.",
          "You reversed a worked-day override and its unused credit.", "scheduler", [
            read(".scheduler-toolbar", "Open the prepared worked day", "The employee worked a Weekend today and has an unused credit.", () => navigate("scheduler", { startDate: c.today })),
            click(cell(c.employeeId, c.today), "Inspect the worked shift", "Open the saved work.", () => drawer("shift")),
            click("#clear-override", "Clear the worked override", "Unused credit can be reversed with the work. Cancel a booked replacement first.", () => drawer("clear-worked-day")),
            read("#clear-worked-day-form", "Review the reversal", "The confirmation identifies the shift and credit that will be reversed."),
            click("#clear-worked-day-form button.danger", "Confirm the reversal", "Restore the original day off and remove the unused credit.", () => !credit()),
            read(cell(c.employeeId, c.today), "Check the restored Weekend", "The original day off resolves on the board again.")
          ]),
        lesson("low-annual", "Record work on approved Annual", "Return the Annual charge and earn a replacement credit.",
          "You saved work on approved Annual and returned the recorded charge to its year.", "scheduler", [
            read(".scheduler-toolbar", "Open today's approved Annual", "This exercise has a charged Annual day today.", () => navigate("scheduler", { startDate: c.today })),
            click(cell(c.employeeId, c.today), "Open the Annual day", "Inspect the recorded leave.", () => drawer("shift")),
            click('[data-open-drawer="low-day-work"]', "Record work on leave", "Use Override day off for worked Annual.", () => drawer("low-day-work")),
            read("#low-day-work-form .hint", "Read the refund", "The recorded Annual charge is returned to its original year and the request deduction is adjusted."),
            click("#low-day-work-form .status-choice.morning", "Choose Morning", "Select the shift actually worked."),
            click("#low-day-work-form button.primary", "Save the worked Annual", "This saves work, returns the eligible Annual charge, and creates a replacement credit.", () => Boolean(credit())),
            read(".workspace", "Inspect the returned balance", "Continue opens the employee's full profile.", () => navigate("profile-page", { profileViewId: c.employeeId })),
            read(".profile-stat-grid", "Check Annual days left", "The returned day is reflected in the employee's Annual remainder. Low Days has its own expiry window.")
          ]),
        lesson("low-alerts", "Available, booked, and overdue credits", "Filter by employee and inspect an overdue record.",
          "You used the person filter and inspected an overdue credit.", "team", [
            read("#team-alerts-tab", "Open replacement alerts", "The exercise prepares an available credit and an overdue credit.", () => navigate("team", { teamTab: "alerts" })),
            read(".replacement-card-grid", "Read the cards", "Check the worked date, use-by date, booking date, and status."),
            select("#replacement-person-filter", c.alternateId, "Filter to one employee", `Choose ${c.alternateName}.`),
            click('[data-credit-id="tutorial-expired"]', "Review the overdue credit", "Overdue credit stays visible for review.", () => drawer("low-day-book")),
            read("#low-day-book-form", "The deadline is enforced", "A passed deadline prevents a new booking. Ask Admin to review policy or exceptional corrections.")
          ])
      ]
    },
    {
      id: "holidays", level: "Holiday coverage", title: "Work around public holidays",
      description: "Read named holidays, compare allocations, and record holiday work.",
      lessons: [
        lesson("holiday-work", "Record work on a public holiday", "Use its named cell to earn a replacement day.",
          "You recorded public-holiday work and earned its replacement credit.", "scheduler", [
            read(".scheduler-toolbar", "Find the holiday", "This named holiday is assigned to the employee today.", () => navigate("scheduler", { startDate: c.today })),
            read(cell(c.employeeId, c.today), "Read the holiday cell", "The bold label is the holiday name. Public Holiday appears beneath it."),
            click(cell(c.employeeId, c.today), "Open the holiday", "Managers can confirm actual work on an assigned holiday.", () => drawer("shift")),
            click('[data-open-drawer="low-day-work"]', "Override the day off", "This workflow earns a credit for confirmed holiday work.", () => drawer("low-day-work")),
            click("#low-day-work-form .status-choice.ground", "Choose On Ground", "Use the location icon for On Ground work."),
            click("#low-day-work-form button.primary", "Save holiday work", "Record the worked shift and its replacement credit.", () => credit()?.reason === "public_holiday")
          ]),
        lesson("holiday-alerts", "Review uneven holiday allocations", "Compare people in the same team and understand Admin review.",
          "You inspected a holiday-allocation alert and the Admin review boundary.", "team", [
            read("#team-alerts-tab", "Open holiday alerts", "One teammate has a prepared holiday while others remain unallocated.", () => navigate("team", { teamTab: "alerts" })),
            read(".holiday-alerts", "Compare your team's allocations", "People are grouped by the number of holiday days they received."),
            read(".holiday-alerts .calendar-workflow-row", "What Admin reviews", "Admin sets the intended entitlement in Review Holiday. Unallocated days become Low Days credit under the saved expiry policy."),
            nav("scheduler", "Check the resulting schedule", "Review saved shifts and confirm actual holiday work from Scheduler."),
            read(".scheduler-top-actions", "Holiday setup is an Admin task", "Adding or removing public holidays and reviewing entitlements requires Admin. Include the team, holiday name, and dates when reporting a correction.")
          ])
      ]
    }
  );

  chapters.push(
    {
      id: "events", level: "Special coverage", title: "Plan events and championships",
      description: "Create team events, revise details, and inspect Annual overlaps.",
      lessons: [
        lesson("event-create", "Create a team event", "Set the event name, date range, and team.",
          "You created a team event and found its strip above the people rows.", "scheduler", [
            openEvents(),
            click('[data-open-drawer="event"]', "Create a new event", "Start an event for a team you manage.", () => drawer("event")),
            fill('#event-form [name="title"]', "Tutorial Live Event", "Name the event", "Enter Tutorial Live Event."),
            fill('#event-form [name="startsOn"]', c.date, "Set the first date", `Use ${c.date}. The end is kept on or after the start.`),
            fill('#event-form [name="endsOn"]', c.end, "Set the last date", `Use ${c.end} as the inclusive end date.`),
            read("#event-teams", "Review the teams", "Managers choose from their managed teams. Events appear on Scheduler and in Annual review."),
            click("#event-form button.primary", "Save the event", "Save publishes it in this practice copy.", () => state().scheduleEvents.some((row) => row.title === "Tutorial Live Event")),
            read(".workspace", "Find it on the schedule", "Continue returns to Scheduler.", () => navigate("scheduler")),
            read(".schedule-events-cell.has-events", "Events have their own strip", "Look under the date headings and above the first person. Event details are separate from recurring rotations.")
          ]),
        lesson("event-edit", "Edit or remove an event", "Save a correction, then confirm removal.",
          "You updated and removed the prepared event.", "scheduler", [
            openEvents(),
            click('[data-event-id="tutorial-event"]', "Open the saved event", "Open Tutorial Championship.", () => drawer("event")),
            fill('#event-form [name="title"]', "Tutorial Championship Final", "Correct the name", "Enter Tutorial Championship Final."),
            click("#event-form button.primary", "Save the change", "The event uses the corrected details.", () => state().scheduleEvents.find((row) => row.id === "tutorial-event")?.title === "Tutorial Championship Final"),
            click('[data-event-id="tutorial-event"]', "Reopen the saved event", "Open the updated event to review removal.", () => drawer("event")),
            click('[data-open-drawer="event-remove"]', "Remove the event", "Removal opens an in-app confirmation.", () => drawer("event-remove")),
            click("#event-remove-form button.danger", "Confirm removal", "Remove the prepared event from the practice schedule.", () => !state().scheduleEvents.some((row) => row.id === "tutorial-event"))
          ]),
        lesson("event-review", "Review Annual during a championship", "Check event context alongside projected coverage.",
          "You inspected an event overlap and completed an Annual review.", "requests", [
            showRequest(),
            read("#approval-events-title", "An event overlaps the request", "Events for the employee's affected teams appear in the review."),
            read(".leave-team-impact", "Compare event coverage", "Inspect the team schedule across the event dates before deciding."),
            read('[data-approve-request="tutorial-request"]', "Review the full decision", "Balance, staffing, coverage warnings, and event commitments all inform the approval."),
            click('[data-reject-request="tutorial-request"]', "Finish the practice decision", "Reject the prepared request to complete this review exercise.", () => request()?.status === "rejected")
          ])
      ]
    },
    {
      id: "analytics", level: "Capacity reporting", title: "Read and export Analytics",
      description: "Choose month ranges, inspect exact chart values, and compare people.",
      lessons: [
        lesson("analytics-range", "Custom ranges, chart points, and CSV", "Apply a month range, inspect a point, and export.",
          "You applied a custom range, inspected an exact chart value, and exported the report.", "analytics", [
            read(".analytics-controls", "Your reporting scope", "Analytics uses saved schedules. Managers see data permitted by their department memberships."),
            select("#analytics-period", "custom", "Choose Custom", "Custom uses whole starting and ending months and years."),
            read("#analytics-custom-range", "Review the endpoints", "The ending month is kept on or after the starting month."),
            click("#analytics-custom-range button", "Apply the range", "Apply rebuilds the report for this range.", () => ui().analytics.status === "ready"),
            { target: "[data-analytics-point]", title: "Inspect this point", text: "Move over the highlighted point for its date, working count, Annual, Sick, and unassigned totals.", emphasis: "focus", action: { type: "hover" }, done: () => Boolean(query("#analytics-point-tooltip") && !query("#analytics-point-tooltip").hidden) },
            click("#analytics-export", "Export CSV", "Download the current scoped report with its people filter and sort."),
            click("#analytics-refresh", "Refresh saved data", "Refresh reloads the saved report for the current controls.", () => ui().analytics.status === "ready")
          ]),
        lesson("analytics-people", "Filter, sort, and compare people", "Compare a hierarchy level and inspect high/low markers.",
          "You filtered by hierarchy, sorted the numeric columns, and read the comparison markers.", "analytics", [
            read(".analytics-people", "The people breakdown", "The table counts person-days from saved assignments in the chosen period."),
            select("#analytics-hierarchy", "artist", "Compare Artists", "Compare people at the same position using the hierarchy filter."),
            click('[data-analytics-sort="working"]', "Sort by Work", "Click Work to order the table by saved work days."),
            read(".analytics-table-scroll", "Read the comparison markers", "Muted green and red identify the highest and lowest nonzero values within each numeric column."),
            select("#analytics-hierarchy", "all", "Restore every position", "All positions returns the complete scoped breakdown."),
            click('[data-analytics-sort="name"]', "Sort by person", "Click Person for a name-based sort.")
          ])
      ]
    },
    {
      id: "preview", level: "Advanced support", title: "See what employees see",
      description: "Use scoped Role Preview to reproduce a visibility issue.",
      lessons: [
        lesson("preview-employee", "Preview and exit an employee's role", "Select a shared Employee and inspect their view.",
          "You inspected an employee's read-only workspace and returned to Manager access.", "settings", [
            read(".manager-preview-form", "Choose a person from your team", "Managers can preview an actual Employee profile in a shared department."),
            select("#role-preview-profile", c.employeeId, "Choose your teammate", `Select ${c.employeeName}.`),
            click("#role-preview-form button.primary", "Start Preview", "Preview uses the employee's role and the teams shared with you.", () => Boolean(ui().rolePreview?.active)),
            read(".role-preview-banner", "Keep track of the preview", "The banner identifies whose workspace is shown. Writes are blocked until you exit."),
            nav("me", "Open their personal view", "My Profile now belongs to the selected employee."),
            read(".my-profile-layout", "Inspect their workspace", "Review their calendar, Annual information, and visible controls when reproducing an issue."),
            click("[data-exit-role-preview]", "Exit Preview", "Exit returns to your Manager view and its editing permissions.", () => !ui().rolePreview?.active),
            read(".sidebar nav", "Return to management", "Use this workflow when helping an employee explain a visibility or access issue.")
          ])
      ]
    }
  );

  chapters[0].lessons.push(
    lesson("personal-edit", "Edit your own name and photo", "Use your profile editor and inspect the saved result.",
      "You saved your own profile name and located the photo control.", "me", [
        click(`[data-open-drawer="profile"][data-profile-id="${c.actorId}"]`, "Edit My Profile", "Open your own profile editor.", () => drawer("profile")),
        read("#photo-dropzone", "Choose or drop a photo", "Use the photo control to choose an image, or drop one here. You can continue this exercise without uploading a photo."),
        fill('#profile-form [name="name"]', c.actorName + " (practice)", "Update the practice name", "Append (practice) to your name, then leave the field."),
        read(".profile-role-field", "Check the protected fields", "Account role, email, allowance, and manual balance changes require Admin."),
        click("#profile-form button.primary", "Save Profile", "Save your profile changes in this practice workspace.",
          () => state().profiles.find((row) => row.id === c.actorId)?.name.endsWith("(practice)")),
        read(".my-profile-layout", "See the saved name", "The personal profile now shows your updated practice name.")
      ])
  );
  chapters.find((chapter) => chapter.id === "team").lessons.push(
    lesson("team-members", "Add an existing member and remove a membership", "Assign an unassigned profile, then remove it from this team.",
      "You assigned a prepared unassigned profile and removed its department membership.", "team", [
        read(".team-overview-actions", "An unassigned profile is ready", "This exercise prepares an existing unassigned employee. Creating a new employee profile requires Admin."),
        click("[data-create-member]", "Add a Member", "Open the pool of existing unassigned profiles.", () => drawer("department-member")),
        click(`#department-member-form [name="profileId"][value="${c.employeeId}"]`, "Select the existing person", `Choose ${c.employeeName}. Multi-selection is supported.`),
        click("#department-member-form button.primary", "Add Selected", "Assign the selected existing profile to this department.",
          () => state().profiles.find((row) => row.id === c.employeeId)?.departmentIds.includes(c.teamId)),
        close(), openPerson(),
        click("#remove-department", "Remove from this department", "Removing a membership keeps the person's profile and recorded scheduling data.",
          () => !state().profiles.find((row) => row.id === c.employeeId)?.departmentIds.includes(c.teamId)),
        read(".team-overview-card", "Review the updated team", "The membership is removed. Use the existing-profile pool to reassign the person when needed.")
      ])
  );
  chapters.find((chapter) => chapter.id === "annual").lessons.push(
    lesson("annual-years", "Review Annual across New Year", "Use a chosen balance year for December and January dates.",
      "You approved a request against its explicitly selected balance year.", "requests", [
        showRequest(),
        read(".approval-balance", "Read Charge to year", "This prepared request crosses December and January but charges the selected balance year. January dates can use the previous year when that is the agreement."),
        read(".vacation-approval", "Check the chosen year", "The selected balance year receives the full eligible charge. Signed remaining balances carry automatically into the next year; Admin enters the initial opening carry."),
        approve(),
        read(".app-notice.success", "The yearly charges are saved", "The request records deductions per year and writes Annual only on eligible dates.")
      ])
  );
  const teamLessons = chapters.find((chapter) => chapter.id === "team").lessons;
  const memberLesson = teamLessons.splice(teamLessons.findIndex((item) => item.id === "team-members"), 1)[0];
  teamLessons.splice(1, 0, memberLesson);
  chapters.find(chapter=>chapter.id==='rotations').lessons.push(
    lesson('rotation-bounded','Limit a change to a date range','Use an optional inclusive end without changing later schedules.',
      'You saved a temporary rotation and preserved the plan outside its dates.','rotations',[
        fill('#rotation-edit-effective-start',c.date,'Set the first day',`Use ${c.date}.`),
        fill('#rotation-edit-effective-end',c.end,'Set the optional end',`Use ${c.end}. The previous ongoing plan resumes after this date.`),
        openRotation(),nightMonday(),rotationDone(),commitRotation(),
        read('.rotation-grid','Inspect the bounded change','Saved date ranges override only their own dates. Daily Annual, Special Leave and manual changes retain their priority.')
      ]),
    lesson('rotation-range','Reuse the displayed week in another range','Apply the current pattern even when nothing has changed.',
      'You staged and saved a separate range without replacing ongoing versions.','rotations',[
        click('[data-open-drawer="rotation-range"]','Also apply to range','Use this without editing a shift first.',()=>drawer('rotation-range')),
        fill('#rotation-range-form [name="startDate"]',c.date,'Choose the first date',`Use ${c.date}. Admin can also use this for historical backfill.`),
        fill('#rotation-range-form [name="endDate"]',c.end,'Choose the last date',`Use ${c.end}. Both endpoints are included.`),
        read('.rotation-range-people','Choose the people','Checked people receive this copy. Each real team’s weekly Lead assignments are copied automatically, including both teams for hybrids.'),
        click('#rotation-range-form button.primary','Stage the copy','Review the marked people before saving.',()=>!drawer('rotation-range')),
        commitRotation(),read('.rotation-grid','Check the range','Dates outside the range retain their saved schedules.')
      ])
  );
  chapters.splice(chapters.findIndex(chapter=>chapter.id==='rotations'),0,{
    id:'special',level:'Agreed leave',title:'Marriage, Maternity and other Special Leave',
    description:'Request agreed dates, review coverage, preserve weekends and keep Annual and Sick unchanged.',
    lessons:[
      lesson('special-submit','Request Special Leave','Choose an active type and individually agreed dates.',
        'You submitted Special Leave independently of Annual and Sick.','requests',[
          click('[data-leave-tab="special"]','Open Special Leave','Special Leave has its own request list.',()=>ui().requestsTab==='special'),
          click('[data-open-drawer="special-request"]','Start a request','Create the request for an eligible person.',()=>drawer('special-request')),
          select('#special-request-form [name="profileId"]',c.employeeId,'Choose the person',`Choose ${c.employeeName}.`),
          select('#special-request-form [name="typeId"]',c.specialTypeId,'Choose the leave type','The dropdown contains active types managed by Admin. No allowance or quota is deducted.'),
          fill('#special-request-form [name="startDate"]',c.date,'Choose agreed dates',`Start on ${c.date}.`),
          fill('#special-request-form [name="endDate"]',c.end,'Choose the end',`End on ${c.end}.`),
          fill('#special-request-form [name="note"]','Tutorial agreement','Record the agreement','Enter Tutorial agreement.'),
          read('#special-request-impact','Review the impact','Scheduled weekends remain weekends. Annual and Sick balances stay unchanged.'),
          click('#submit-special-request','Submit Special Leave','Save the pending request.',()=>state().specialLeave.requests.some(r=>r.note==='Tutorial agreement')),
          read('.request-row','Find the request','The request is pending until an authorized decision is recorded.')
        ]),
      lesson('special-review','Approve and cancel Special Leave','Review one agreed week and restore it safely.',
        'You approved Special Leave, preserved weekends and cancelled it to restore prior shifts.','requests',[
          click('[data-leave-tab="special"]','Open Special Leave','Review the prepared request.',()=>ui().requestsTab==='special'),
          click('[data-request-id="tutorial-special"]','Inspect the agreement','Check the person, type and dates.',()=>drawer('special-detail')),
          read('.special-coverage','Review team coverage','Expand the coverage details if needed. Weekends remain unchanged, with no Annual or Sick deduction.'),
          click('[data-special-decision="approved"]','Approve agreed leave','Record the agreed dates.',()=>state().specialLeave.requests.find(r=>r.id==='tutorial-special')?.status==='approved'),
          click('[data-special-filter="approved"]','Open approved history','Find the approved Special Leave.'),
          click('[data-request-id="tutorial-special"]','Reopen the approved record','Review before cancelling.',()=>drawer('special-detail')),
          click('[data-special-decision="cancelled"]','Cancel approved leave','Cancellation restores the previous shifts recorded for this request.',()=>state().specialLeave.requests.find(r=>r.id==='tutorial-special')?.status==='cancelled'),
          read('.workspace','Check restoration','The historical request remains recorded as cancelled. Annual and Sick still have their original balances.')
        ]),
      lesson('special-reject','Reject a pending Special Leave request','Decline a request without changing schedules or balances.',
        'You rejected a Special Leave request and retained its history.','requests',[
          click('[data-leave-tab="special"]','Open Special Leave','Use the separate request list.'),
          click('[data-request-id="tutorial-special"]','Inspect the prepared request','Review dates and coverage.',()=>drawer('special-detail')),
          click('[data-special-decision="rejected"]','Reject the request','This records a decision without creating leave shifts.',()=>state().specialLeave.requests.find(r=>r.id==='tutorial-special')?.status==='rejected'),
          click('[data-special-filter="rejected"]','Find the saved decision','Rejected requests stay available for review.'),
          read('[data-request-id="tutorial-special"]','Read the history','The rejected record retains its original type and dates.')
        ])
    ]
  });
  chapters.push({id:'admin-reference',level:'Optional · Admin practice',title:'Admin setup and country-aware leave',
    description:'A separate Admin practice copy explains settings that managers report to you.',lessons:[
      lesson('admin-special-types','Add and remove Special Leave types','Maintain request choices without rewriting history.',
        'You added and removed a type; existing recorded leave identities remain unchanged.','settings',[
          click('#settings-special-tab','Open Special Leave settings','This lesson temporarily uses Admin in the isolated practice copy.'),
          fill('#special-type-form [name="label"]','Tutorial agreed leave','Name a new type','Enter Tutorial agreed leave.'),
          click('#special-type-form button.primary','Add the type','It becomes available for new requests.',()=>state().specialLeave.types.some(t=>t.label==='Tutorial agreed leave'&&t.active)),
          click('[aria-label="Remove Tutorial agreed leave"]','Remove it from future requests','Removing a type keeps its earlier requests and recorded schedule labels.',()=>state().specialLeave.types.some(t=>t.label==='Tutorial agreed leave'&&!t.active)),
          read('.special-removed-types','Review removed types','Removed types cannot be selected for new requests. Previously recorded ones stay intact.')
        ]),
      lesson('admin-holiday','Create a country-eligible public holiday','Select dates in Scheduler, then review the intended entitlement.',
        'You saved a country-aware holiday without counting ineligible countries as owed days.','scheduler',[
          click('#enter-public-holiday','Enter Public Holiday mode','Holiday setup happens in Scheduler.',()=>Boolean(ui().holidaySelection)),
          read('.country-choices','Choose eligible countries','Egypt, UAE and KSA can be combined. Only people based in the eligible countries belong in this holiday’s entitlement comparison.'),
          fill('#holiday-date-range [name="startDate"]',c.date,'Choose the first date',`Use ${c.date}.`),
          fill('#holiday-date-range [name="endDate"]',c.end,'Choose the last date',`Use ${c.end}.`),
          click('#holiday-date-range button','Select eligible work days','Existing weekends, Annual, Sick and other leave are excluded before saving.',()=>ui().holidaySelection?.cells.size>0),
          click('[data-open-drawer="holiday-selection"]','Review Holiday','Review the selected people and days.',()=>drawer('holiday-selection')),
          fill('#save-holiday-selection-form [name="name"]','Tutorial country holiday','Name the holiday','This name becomes the bold label in the cells.'),
          read('#holiday-allocation-preview','Review entitlement and shortfalls','Set Holiday days per person to the agreed entitlement. Shortfalls create Low Days credits only for eligible people; the saved expiry window applies.'),
          click('#save-holiday-selection-form button.primary','Save Public Holiday','Save the reviewed holiday.',()=>state().publicHolidays.some(h=>h.name==='Tutorial country holiday')),
          read('.schedule-grid','Inspect the holiday','Named green cells show the holiday. Use Public Holidays to edit or remove it later.')
        ]),
      lesson('admin-expiry','Set the Low Days expiry window','Change the policy for newly earned and reviewed credits.',
        'You saved an expiry policy in the independent Admin practice copy.','settings',[
          click('#settings-schedule-tab','Open Schedule settings','Admin manages the Low Days window.'),
          fill('#low-day-expiry-form [name="days"]','30','Set calendar days','Enter 30. Existing credit deadlines retain their recorded dates.'),
          click('#low-day-expiry-form button','Save expiry','This applies to new work confirmations and newly reviewed holidays.',()=>state().lowDayExpiryDays===30),
          read('#low-day-expiry-form','Check the policy','The due date is calculated from the worked date; holiday shortfalls use the reviewed holiday’s reference date.')
        ]),
      lesson('admin-profile-balances','Location, allowance and opening carry','Understand profile settings that affect holiday eligibility and Annual.',
        'You inspected country, carry and Annual settings without changing the testing copy.','team',[
          click('#team-directory-tab','Open Directory','Find a person to inspect.',()=>ui().teamTab==='directory'),
          openPerson(),openProfile(),
          read('#profile-form','Review the profile fields','Based in uses Egypt, UAE or KSA. Annual allowance, opening carry and remaining days are separate fields. Signed balances are allowed; future years carry the full remainder automatically.'),
          read('#profile-form','Keep eligibility separate from appearance','Schedule placement only changes capacity display. Country determines public-holiday eligibility; actual team memberships retain Lead and access scope.'),
          close()
        ])
    ]});
  return updateTimeOffChapters(chapters,c,bridge);
}
