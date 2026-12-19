# Project TODO

- [x] December 19: user confirmed migration 056/all five audit 046 checks and authorized PR #71 merge. Full CI passed for implementation head `d6b5737`.
- [ ] Verify the original deployment after PR #71 merges: weekly holiday allocation, My Profile tabs, Holiday-only limits, automatic daily Weekend-to-work credits, official holiday dates, and scoped Requests. The demo already runs the matching implementation and retains testing work.

- [ ] Verify PR #71 official holiday dates and department Requests visibility: before/after person bookings must not extend the Holidays row; switch Admin/Lead/Employee with a prior person filter, use View all requests when Pending is empty, and check Annual/Special review scope. Demo access correction must retain testing edits after one keyword re-entry. Live Motion Graphics Lead correction was explicitly approved and saved; migration 056 remains unapplied.

- [ ] Verify demo-only keyword entry, rejected account API requests, internal persona switching and saved-copy retention. Original sign-in stays unchanged.

- [ ] Verify the December 18 demo refresh: End tutorial during/after lessons restores saved state, older testing copies reset on next open/reload, fresh live baseline matches the private export, and new work persists independently. No production migration is applied for this task.

- [x] Apply migration 056 and pass all five audit 046 checks before releasing PR #71. User confirmation received December 19. Use `docs/HOLIDAY_ONLY_AND_DAILY_WORK.md` for post-release workflow checks; demo histories stay preserved.

- [ ] Review/release weekly Holiday planning and the Days owed workspace in original/demo. Verify department context, one-week arrows, cross-week selections, planning statuses, filters, booking details/return protection and artist self-service using `docs/WEEKLY_HOLIDAYS_AND_ALERTS.md`. No SQL migration.
- [x] Migration 055 and all five audit 045 checks confirmed; PR #70 merged and original/demo verified.

This file tracks current priorities. Reorder and update it as work progresses. Completed items should move to the completed section rather than disappearing immediately.

## Now

- [ ] Review/release PR #71 My Profile tabs in original/demo: Schedule identity/department/position/calendar/Upcoming; Leave & balances credit space and compact cards; no Access card; keyboard tabs, retained month and artist calendar picking. No migration.

- [ ] Review PR #71 follow-up in original/demo: Requests filter placement, Rotations eye toggle/editability, scoped holiday row, compact My Profile credits/request padding and two-line Demo Access. Verify narrow containers, unchanged balances and guided practice. No migration.

- [x] Release staffing toggles and lead grid: migration 055/audit 045 confirmed, PR #70 merged, original/demo verified using `docs/COMPACT_OPERATIONS.md`.

- [x] Merge PR #68 after passing checks; verify compact Settings panels and threshold saving in original/demo. No migration required.
- [x] User confirmed migration 054/all five audit 044 rows; PR #69 merged and original/demo allowance controls were verified.

- [ ] Release holiday draft cancellation/removal: apply migration 053, pass all five audit 043 checks, review/merge the matching PR and verify original/demo using `docs/HOLIDAY_LIFECYCLE.md`.

- [x] User confirmed migration 052 and all five audit 042 checks on 2026-12-14.
- [ ] Release department holiday selection and shift staffing alerts: pass CI, merge PR #66 and verify both original and demo using `docs/DEPARTMENT_STAFFING.md`. Continue applying fixes to both until the user says "Stop applying to demo".

- [x] User confirmed migration 051 and all five audit 041 checks before PR #64 merged.
- [ ] Verify the refreshed independent manager demo and shared Requests tutorial using `docs/MANAGER_DEMO.md`. Follow `docs/HOLIDAY_TIME_OFF_WORKFLOWS.md` for production role checks and preserved legacy bookings.
- [x] User confirmed migration 050 and all five audit 040 checks before PR #62 merged.

- [ ] Apply migration 050 and pass audit 040 before releasing green Marriage Leave, preserved Special Leave weekends and automatic per-team range copies. Verify Requests, Scheduler, My Profile, cancellation/restoration, hybrid copies and unchanged Annual/Sick balances using `docs/SPECIAL_WEEKENDS_AND_RANGE_COPIES.md`.

- [ ] Activate bounded rotations after review: apply migration 048, pass all five audit 038 checks, and verify optional ends plus Also apply to range using `docs/ROTATION_RANGES.md`. October backfill must leave November/December versions, exceptions and balances intact.
- [x] Apply migration 047, pass all five audit 037 checks and merge PR #58; verify flexible Special Leave types in production.

- [ ] Activate and verify flexible Special Leave types: apply migration 047, pass all five audit 037 checks, add/remove types in Settings, verify a removed type is absent from new requests while historical requests and approved shifts remain intact. Check request/approve/reject/cancel, lead replacement, profiles and Analytics without Annual/Sick changes. See `docs/SPECIAL_LEAVE_DESIGN.md`.
- [x] Apply migration 046, pass all five audit 036 checks and merge PR #57. The new type-catalog follow-up supersedes allowance configuration.

- [ ] Verify that Day Off Type preserves tile widths, heights, column alignment and horizontal scroll position at all three Scheduler zoom levels after the layout fix releases. No migration is required.
- [ ] Verify Scheduler's Day Off Type and Override Effects button polish: short label, centered matching icon/text spacing, red when On, open eye when visible and crossed eye when hidden. No migration is required.
- [ ] Verify Override Effects, clean profile headers/details, and placement in leaf/parent team filters, including a scoped Lead, after PR #54 releases. User confirmed migration 045 and all five audit 035 checks passed; memberships and daily lead eligibility must stay intact.
- [ ] Verify Team → Alerts → replacement booking: eligible historical dates, dim disabled dates, hover/focus feedback, month navigation and coverage preview. Migration 044 and audit 034 passed before PR #53 merged; credit expiry is unchanged.
- [ ] Verify profile preview proportions, tiny country flags, background profile saves, collapsible Team department browsing, clear active tabs, negative Annual alerts and timed notifications after the UI follow-up releases.
- [ ] Verify Analytics defaults to 1 November 2026 in month/quarter/year/custom views and CSV, with earlier history available only by explicit opt-in.
- [ ] Set real profile locations, enter opening carry, and verify country scope and January charging using `docs/ANNUAL_CARRY_AND_COUNTRIES.md`. Migration 043 and audit 032 passed before PR #52.

- [ ] Verify the centered editor and Manager-with-Lead boundaries in production. Migration 035 and all five audit 024 checks passed before merging PR #39.
- [ ] Verify holiday setup, worked-day confirmation, booking, and role-scoped Alerts in production. Migration 036 and all five audit 025 checks passed before merging PR #41.
- [ ] Verify production Events, Manager preview, and Analytics readability. Migration 037 and audit 026 passed before merging PR #42.
- [ ] Verify Scheduler holiday ranges, per-team alerts, and worked leave credits in production. Migration 038 and audit 027 passed before PR #43 merged.
- [ ] Verify Scheduler holiday edits, removal, and daily lead replacement in production. Migration 039 and audit 028 passed before PR #44 merged.
- [ ] Verify country-aware holiday shortfalls and worked-override reversal in production. Migration 040 and audit 029 were confirmed before PR #45.
- [ ] Verify grouping and dual-team lead coverage in Scheduler and Rotations. Migration 042 and audit 031 were confirmed before PR #51.
- [ ] Review the three confirmed pending onboarding submissions in Admin Team → Pending profiles and link each to the correct existing operational profile. Diagnosis is complete; avoid duplicate profiles and preserve their schedules/balances.

- [ ] Verify production Analytics after PR #37 deployment: inspect Admin all-team/department views and Lead-only scope. Employees must have no Analytics access. Migration 034 and all five audit 022 rows are confirmed applied. See `docs/ANALYTICS.md`.

- [ ] Apply `028_harden_annual_eligibility.sql` and pass audit 016 before relying on overlap protection in production.
- [ ] Deploy the matching role-scoped UI and Admin Role Preview, then verify Admin, Lead, and Employee boundaries in production.
- [x] Keep the reviewed app available for internal preview at `https://sport360-scheduler.vercel.app`.
- [x] Apply `026_self_service_profile_onboarding.sql`, pass audit 014, deploy the reviewed onboarding UI, enable prelaunch signup, and verify the public isolation page in Chrome, Edge, and Firefox.
- [~] Keep the Phase 4 production gate open: full SQL export/restore is blocked by local Docker/WSL, with dashboard CSV export as the temporary preview-only backup path.
- [x] Verify the production Admin workflow in Chrome, Edge, and Firefox: sign-in, hidden signup, Scheduler, People, Departments, Rotations, Requests, Activity, Settings, and startup console health.
- [x] Verify Manager / Lead / Artist saves and parent/sub-department lead assignment against the live database, including returning a parent daily override to weekly rotation through the Scheduler.
- [x] Apply `024_fix_parent_department_lead_validation.sql`, run audit 012, verify the parent-department write in production, and remove the temporary verification row.

- [x] Apply migration 049, pass all five audit 039 checks and merge PR #61. Use `docs/ROTATION_TEAM_SCOPES.md` for production checks of October history and real-team saves.

## Next

- [x] Implement Special Leave for review: country/type Settings, per-occasion Marriage/Maternity/Paternity allowances, separate requests/decisions, protected schedule exceptions, cancellation/restoration, lead replacement and Analytics. Superseded by D-081: dates are individually agreed and types are managed in Settings.

- [ ] Reconcile duplicate signup and operational profiles, start scheduling from November 2026, and set each person's allowance/current Annual remainder directly through Admin Edit Profile. Skip pre-November reconstruction and historical Annual requests; follow `docs/BACKFILL.md` for the opening-balance procedure.
- [ ] Repair Docker/WSL or use another machine so `npm.cmd run backup:manual` can create a full Supabase SQL export.
- [ ] Restore the verified export into a non-production Supabase project.
- [ ] Pilot one department for five business days and record signoff.
- [ ] Design and migrate Events: event dates, visibility, assigned people, optional On Ground prompt, calendar display, and audit trail.

## Deferred

- [ ] Complete the first real employee submission and Admin link-or-create round trip in production when employee testing resumes.
- [ ] Verify Department Lead, Employee, and unmatched-account production boundaries in Chrome, Edge, and Firefox after claimed test accounts are available.
- [ ] Configure the Google OAuth client and Supabase Google provider, then enable `SPORT360_GOOGLE_AUTH_ENABLED` and verify the live callback in Chrome, Edge, and Firefox.

## Later

- [ ] Phase 5: add annual cancellation, rejection comments, and richer request history.
- [ ] Phase 5: add Activity live search and employee, department, date, and action filters.
- [ ] Phase 5: add notifications and advanced scheduler bulk tools.
- [ ] Phase 5: complete mobile workflows if mobile becomes a supported target.
- [ ] Phase 6: extract stable domains from `src/main.js` and split CSS by stable boundaries.
- [ ] Phase 6: add migration automation, broader integration, accessibility, performance, and observability checks.
- [ ] Phase 6: split decisions into individual ADR files when the current log becomes difficult to scan.

## Recently Completed

- [x] User set Abdelrahman Medhat's Annual investigation aside. The supplied report showed 12 → 11 after a one-day approval, then the manual 15 allowance / 5 carry / 2 remaining correction. Profile and ledger agreed; all seven function fingerprints matched the isolated test, which preserved an edited balance through approval. No live balance was changed; the missing earlier intended edit remains unproven.

- [x] User confirmed migration 034 applied and all five audit 022 checks true on 2026-11-10, clearing the Analytics database gate for PR #37.

- [x] User confirmed migration 033 applied and all five audit 021 checks true on 2026-11-09, including the active named Cron job; the database gate for PR #36 is cleared.
- [x] Built automatic Cairo calendar-year Annual renewal, retained per-year balances, year-scoped atomic deductions, stale-edit protection, and isolated database/browser tests.
- [x] Added foldable department nesting, separate Hierarchy/Directory tabs, drag/drop and keyboard-accessible level editing, clearer unset job titles, and centered Team action buttons. No new migration or production-data changes.
- [x] Applied migration 032 and passed all five audit 020 checks for later-version review and scoped Apply onward.
- [x] Confirmed the targeted empty November 8 Lead version cleanup restored continuing November 1 Lead assignments; built explicit review to prevent silent later-version cutoffs.
- [x] Added a modest week-boundary gap and clarified Edit daily leads while retaining direct one-time Scheduler shift edits.
- [x] Applied migration 031 and passed all five audit 019 checks for atomic rotation drafts and saved-date correction.
- [x] Built immediate rotation/Lead previews, changed-person markers, account-scoped pending drafts, shared date inheritance, one atomic department save, and targeted Admin saved-date correction.
- [x] Applied migration 030 and passed all five audit 018 checks for explicit Lead choices and Admin rotation reset.
- [x] Applied migration 029, passed all five audit 017 checks, and merged/deployed PR #31 for direct rotation editing and copy/paste.
- [x] Removed implicit first-person weekly leads, added Lead to each day's picker, and built an Admin-confirmed reset to No Template.
- [x] Built direct empty/populated rotation-cell editing, removed Edit Rotation/Continue, and added reviewed individual/department pattern copy-paste with atomic, effective-dated saves.
- [x] Completed the approved scheduling reset; all six reset checks returned zero while profiles, departments, permissions, and activity were retained.
- [x] Pinned Scheduler controls outside the horizontal scroller, simplified zoom to percentage/icons, removed board filters and redundant lead/coverage rows, and fixed saving/clearing daily changes without lead-edit mode.
- [x] Added numbered closed week bands, kept Weekend/Annual/Sick rails visible at rest, and enforced non-overlapping Annual eligibility in the UI and database migration.
- [x] Strengthened Monday week boundaries and made Weekend/Annual/Sick cells recede at rest while restoring full clarity and brightness on hover or keyboard focus.
- [x] Made Lead replace the underlying working shift across schedule surfaces, added subdued hatching for Weekend/Annual/Sick, limited Pending Annual to working days, strengthened semantic scan cues, and added clear Monday week separators.
- [x] Unified People, Hierarchy, and Departments into one Team workspace, moved annual-request review into a centered impact modal, added restrained status tinting across operational calendars, and placed weekly lead selection as a red star inside rotation shifts.
- [x] Restored direct one-time shift editing, added a team rotation preview to annual approvals, bundled People/Hierarchy/Departments into Team navigation, refined Scheduler controls, and removed full-shell redraws from rotation pattern choices.
- [x] Reworked Scheduler and profile calendars into separated rounded charcoal cards, removed every status tint from their surfaces, and kept shift identity exclusively on icons and compact markers.
- [x] Completed the second cinematic interior pass with navigation-only staggered entrances, a floating glass workspace hierarchy, richer panel and list depth, and neutral schedule/calendar surfaces that confine shift colors to icons.
- [x] Added the cinematic Sport360 polish layer: nuanced red/black glass surfaces, highlight glows, elevated primary actions, hover/press feedback, staggered view entrances, animated drawers, and reduced-motion support.
- [x] Applied migration 027, passed every audit 015 check, and added a read-only Admin Role Preview that uses existing profiles without changing the Supabase session.
- [x] Replaced the inline pending-onboarding badge and edit form with a dedicated Admin setup status view that keeps profile corrections available on demand.
- [x] Added a runtime-gated Google sign-up/sign-in option that preserves prelaunch isolation and Admin-approved profile onboarding.
- [x] Merged PR #17, enabled the production onboarding flags, and passed the public no-scheduler-shell check in Chrome, Edge, and Firefox.
- [x] Replaced email-matched reservations with isolated name/photo onboarding submissions and an explicit Admin link-or-create workflow.
- [x] Applied migration 025, completed audit 013, enabled the production prelaunch flags, and verified the public claim page in fresh Chrome and Edge sessions without exposing the scheduler shell.
- [x] Added a prelaunch account flow that reserves email-matched employee profiles without granting scheduler access, while preserving full access for the existing Admin account.
- [x] Merged PR #12, loaded asset version `phase4-parent-lead-cleanup-v1` in production, created a parent Video Unit override, reopened it with Omar selected, returned it to weekly rotation, and confirmed the cleared state survived reload.
- [x] Merged PR #11 into `main` after migration 024, audit 012, production parent-write verification, cleanup, and all review checks passed.
- [x] Added local regression coverage for descendant-member parent leads and returning a parent daily override to weekly rotation through the Scheduler.
- [x] Applied migration 024 in production, passed all three audit 012 checks, verified the parent-department write, and confirmed the guarded cleanup left zero temporary rows.
- [x] Completed the production Admin read-only matrix in Chrome, Edge, and Firefox and verified harmless Manager / Lead / Artist saves plus a restored sub-department lead override.
- [x] Applied migrations 022 and 023 in Supabase for the simplified hierarchy and parent/sub-department lead scope.
- [x] Published and verified the Vercel internal preview, including production runtime configuration and recovery assets.
- [x] Added self-service Supabase password recovery with generic account-status messaging, a protected new-password screen, temporary-session cleanup, and regression coverage.
- [x] Replaced duplicated, contradictory Supabase sign-in failures with one accurate recovery message and regression coverage.
- [x] Completed the Phase 1 UI/UX audit fixes for compact text legibility, coverage-warning clarity, accessible control states, visible keyboard focus, and reduced motion.
- [x] Switched user-facing leave language from Vacation to Annual, simplified hierarchy to Manager / Lead / Artist, and added the Supabase migration for durable Artist saves.
- [x] Cleaned remaining Annual labels in profile/day drawers, dimmed My Profile off days, and added the parent/sub-department lead assignment migration.
- [x] Added Scheduler/Rotations edit-mode staging, hover lead assignment, normal pointer cursor, and the first pass of futuristic UI polish.
- [x] Accepted online internal preview before the full production backup gate, while keeping production readiness blocked until export/restore is verified.
- [x] Recorded passing local verification, passing GitHub checks, and Netlify deploy-preview status in the production rehearsal report.
- [x] Added a one-command Phase 4 local verification runner for syntax, unit, build, and smoke checks.
- [x] Added a production rehearsal report template for recording export, restore, health-check, monitoring, and rollback results.
- [x] Added a manual backup folder verifier for Free-plan export completeness checks.
- [x] Added and verified a backup prerequisite check that works through the Supabase CLI `npx` fallback.
- [x] Added a Supabase Free-plan manual export helper and backup ignore rules.
- [x] Documented production backup/export, restore rehearsal, migration log, health check, monitoring, and rollback procedures.
- [x] Replace committed environment details with generated runtime configuration.
- [x] Generate production configuration from Netlify variables and ignored local configuration.
- [x] Disable public signup in production and verify Admin-created onboarding.
- [x] Add GitHub Actions Chromium smoke tests for demo-mode browser coverage.
- [x] Added and passed automated viewport smoke coverage for 1024px, 1280px, 1440px, and 1920px desktop widths.
- [x] Fixed Scheduler/Rotation hover states so cells glow in their own status color with a smoother gradual transition.
- [x] Removed heavy coverage drawer row lines and made Scheduler/Rotation non-working cells quiet by default with stronger hover and filter focus.
- [x] Cleaned up Scheduler department labels, restored full day details for covered dates, improved non-working hover visibility, and added shift/status filtering.
- [x] Made Scheduler vertical bars calmer and allowed any department member to be assigned as day lead.
- [x] Fixed focused lead assignment saving for the opened department/date and kept approved vacation days from being labeled as manual overrides.
- [x] Simplified schedule visuals around working/non-working base states and made missing-lead assignment a focused centered modal.
- [x] Made Sick red, strengthened On Ground, removed manual Vacation overrides, and added missing-lead alerts/replacement prompts.
- [x] Made Vacation blue with a subtle beach/water treatment and gave On Ground a distinct teal terrain treatment across profiles and Scheduler.
- [x] Updated Departments focus view to show seniority structure, clearer parent/sub-department tabs, and manager markers.
- [x] Reworked Departments into a focused team-style overview with compact department switching and visible member chips.
- [x] Improved Departments hierarchy display and added a Details view beside the tile view.
- [x] Added Scheduler month-title arrows, month-start snapping, removed New Profile from Scheduler, and introduced parent/sub-department structure.
- [x] Moved Scheduler controls into the month bar, added start-date picking, Monday week dividers, Rotation lead icons, and quieter unavailable cells.
- [x] Added a horizontal Scheduler month bar with left/right range arrows above the date headers.
- [x] Added Scheduler lead icons on shift cards, softer schedule colors, and explicit 1-week/2-week/1-month zoom controls.
- [x] Persisted Admin profile department memberships through one guarded Supabase RPC so multi-department edits survive refresh.
- [x] Added Admin-only profile deletion for setup-stage pseudo profiles.
- [x] Changed departments to equal memberships, removed Department Lead tags from hierarchy, and added multi-department hierarchy filters.
- [x] Added authorized Admin profile update and membership-table schema-cache fallbacks so profile edits persist in live Supabase.
- [x] Made the Hierarchy view department-scoped with primary-only/all-departments modes and labeled today directly on Scheduler date headers.
- [x] Added multi-department memberships, self-service title updates, and the hierarchy workspace.
- [x] Added profile seniority, department-lead eligibility, weekly lead rotations, and Scheduler daily lead overrides.
- [x] Added consistent mutation loading, disabled, success, retry, offline, and failure states.
- [x] Extracted pure schedule logic and added Node unit tests plus GitHub Actions syntax/test/build checks.
- [x] Added a production-build Chromium smoke test covering app load and primary navigation.
- [x] Moved new profile photos to private Supabase Storage with legacy fallback.
- [x] Completed department-wide rotation editing with multi-person selection and shared weekly patterns.
- [x] Added and verified atomic, history-preserving batch rotation saves for Admin and Department Leads.
- [x] Passed all eight department rotation history, validation, atomicity, and role-boundary audit checks.
- [x] Added full personal and employee profile calendar views.
- [x] Added four People views.
- [x] Improved department membership assignment and removal.
- [x] Separated rotational shifts from daily exceptions.
- [x] Added user-created rotation presets.
- [x] Improved the daily schedule editor with live coverage preview.
- [x] Improved vacation approval balance and coverage impact visibility.
- [x] Improved Activity filtering and visual differentiation.
- [x] Connected the local project to GitHub through a safe review branch and draft PR.
- [x] Added living repository documentation and Codex agent instructions.
- [x] Added a dependency-free production build and hosting configuration.
- [x] Reconciled the live Supabase schema and applied claimed-user security hardening.
- [x] Completed Supabase read-policy tests for Admin, Lead, Employee, and unmatched accounts.
- [x] Completed 17 rollback-safe Supabase write-policy checks with no failures.
- [x] Completed browser UI regression for Admin, Department Lead, and Employee permission boundaries.
