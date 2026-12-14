# Product Vision

## Vision

Sport360 Scheduler should give teams one dependable place to understand who is working, who is unavailable, how departments are covered, and what schedule changes need attention.

The product should feel fast and calm under operational pressure. A manager should be able to scan a department, spot a coverage issue, make a daily change, and understand its impact without decoding a spreadsheet or moving between several tools.

## Core Goal

Build a dark, compact, Supabase-backed workforce scheduler that supports:

- Employee profiles that can exist before users create accounts.
- Self-service account profiles that remain isolated until an Admin links or creates the operational employee profile.
- Multiple departments with admins and department leads.
- Weekly rotation patterns with effective dates and preserved history.
- Daily schedule overrides and exceptions.
- Annual requests, approval, balance deduction, and schedule impact.
- Special Leave requests with Admin-managed types and individually agreed dates, independent of Annual and Sick balances.
- Country-eligible holiday entitlements with country day counts and optional individual agreements, independent of allocated dates, separate Low Days for confirmed work, and deadline alerts.
- One exact-date request workflow for Annual, Holiday Days, Low Days, planned holiday leave and Special Leave, with calendar selection and scoped supervisor substitutions.
- Team and organization events visible on the schedule and during Annual review.
- Personal and employee calendar views.
- Clear activity history for important operational changes.
- Admin/Lead-only schedule analytics for staffing, shift distribution, and dated leave, within each viewer's department scope.

## Primary Users

### Admin

The sole unrestricted account. Manages departments, people, access roles, rotations, schedules, requests, statuses, and system-level settings.

### Department Lead

Reads and manages current and future schedules, rotations, and requests only for directly assigned teams. Changing team membership or position additionally requires Manager position. Role and Annual balance changes remain Admin-only.

### Team structure

Video Unit contains Video Edit and Motion Graphics; people belong to either team or both, never directly to the container. Artist, Lead, and Manager are positions, separate from access roles. Titles follow team and position automatically. A Manager with Employee access cannot change structure; a Manager with Lead access can manage their own teams. Changing a hybrid person's global position requires management of both teams.

### Employee

Reads personal and directly assigned department schedules, rotations, profiles, and hierarchy. Requests personal Annual, Holiday Days, Low Days, planned holiday leave and Special Leave using dates or their calendar; edits only their own name and profile photo.

## Product Principles

1. **Scan before reading.** Color, symbols, hierarchy, and spacing should reveal the state before detailed text is needed.
2. **Impact before confirmation.** Schedule and annual changes should show coverage or balance consequences before saving.
3. **History must remain trustworthy.** Future rotation changes must not rewrite past schedules.
4. **Operational density without clutter.** The interface should use space efficiently while remaining calm and legible.
5. **One source of truth.** Production state belongs in Supabase, protected by RLS and server-authoritative functions where needed.
6. **Progressive detail.** Lists and drawers should stay concise; richer profile and calendar information belongs on dedicated views.

## In Scope

- Shift/status scheduling by label rather than precise clock-in hours.
- Department coverage targets and warnings.
- Versioned weekly rotations, optional inclusive end dates, and explicit range applications that preserve schedules outside the chosen dates.
- Daily manual overrides and exceptions.
- Annual balances with signed carryover, automatic calendar-year renewal, explicitly chosen request balance years, retained yearly records, and approval workflows.
- Profile, department, role, and membership management.
- Activity/audit visibility.
- Desktop-first responsive web UI.

## Out of Scope For Now

- Payroll, compensation, overtime, and invoicing.
- Accurate time tracking or attendance hardware.
- Complex labor-law calculations.
- Recruitment and applicant tracking.
- Full HR document management.
- Native mobile applications.

## Success Looks Like

- A manager can identify coverage risk in seconds.
- A daily schedule adjustment takes only a few deliberate clicks.
- Annual approval clearly explains balance and coverage impact.
- Employees can understand a month of work and exceptions without visual noise.
- Important changes are attributable and reviewable.
- New contributors or agents can understand the project without relying on chat history.
