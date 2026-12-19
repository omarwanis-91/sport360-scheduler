# Sport360 Scheduler Roadmap

This document is the durable phased plan for Sport360 Scheduler. It records what has been completed, the current project position, the acceptance gate for each phase, and the intended path to production. `docs/TODO.md` remains the short actionable queue.

## Current Position

On December 19, the user confirmed migration 056 and all five audit 046 checks passed, and authorized merging PR #71. The full CI suite passed for implementation head `d6b5737`; the release gate is satisfied. Verify the original deployment after merge; the manager demo already has the matching mechanics, official-date holiday row and approved scoped access correction, with testing histories preserved.

PR #71 follow-up limits Scheduler's holiday timeline to official dates and fixes stale Requests person filters with a View all requests empty-state action. The user approved a specific Employee-to-Lead correction for the existing Motion Graphics manager; live Admin UI saved that role without changing membership or balances. The demo receives the same targeted correction once per saved copy after keyword verification, preserving the December 18 baseline date and new testing work. No additional migration; the existing migration 056/audit 046 release gate remains.

Demo entry now uses only the existing keyword; the internal Demo Access persona switcher stays available. This code-only update retains the December 18 baseline, reset generation and saved testing copies. Original-site authentication and pending migrations are unchanged.

The December 18 demo-only follow-up adds End tutorial to active/completed lessons and refreshes the baseline from current live operational data (11 profiles, 13 rotation ranges, 60 overrides, eight Annual requests and one Special Leave request). A user-requested reset generation discards earlier browser testing copies on next open/reload, then retains new independent work. No migration is needed for this refresh; production migration 056 remains pending. Verify Tutorial → End tutorial halfway and at completion, old-copy removal and post-reset persistence.

PR #71 now also includes Holiday-only date flexibility, entitlement caps, resolved Lead/readable review shifts, dated staffing markers with two strictly-below thresholds, and atomic specific-date Weekend-to-work Low Day credits. Original release requires migration 056 and all five audit 046 checks before merge. Demo and tutorial use the same mechanics with the existing private baseline and saved histories. See `docs/HOLIDAY_ONLY_AND_DAILY_WORK.md`. The prior CI profile-tab test regression is corrected in this follow-up.

My Profile's Schedule and Leave & balances tabs are implemented for review in PR #71. Identity, department/position, calendar and Upcoming lead the default tab; Days owed and compact balance/statistic/history cards live in a separate bounded dashboard. Access cards are removed. Original/demo and guided practice share the change; no migration. The December 15 PR head passed full CI before this follow-up.

The PR #71 UI review also includes distributed Requests filters, a shared Rotations day-off display toggle, a dedicated Scheduler holiday row, compact profile credits/request padding and readable Demo Access identity. Original and demo share this follow-up; no migration. The prior PR #71 head passed full CI before this follow-up.

Weekly holiday allocation and the Days owed workspace are implemented for review in original/demo. Department context, seven-day arrow navigation, retained selections, aligned planning statuses and on-demand booking details replace date-range allocation and the card wall. No migration is required. See `docs/WEEKLY_HOLIDAYS_AND_ALERTS.md`. PR #70 merged after migration 055 and all five audit 045 checks were confirmed.

Staffing on/off controls, full-width Settings columns, holiday date-column toggling and the multi-date lead assignment grid shipped in PR #70 after migration 055/audit 045 confirmation. PR #69 merged after migration 054/audit 044 confirmation. See `docs/COMPACT_OPERATIONS.md`.

PR #68 merged on 2026-12-14 after successful checks. Settings panels now have inner padding and bounded form widths in original and demo; no migration was needed.

Country holiday allowances and optional person exceptions are implemented for review on 2026-12-14 for both original and demo. Migration 054 and all five audit 044 checks gate the original-site release. Admin sets whole day counts in the existing declaration step, then uses the department allocation screen. Existing history remains unchanged. See `docs/HOLIDAY_ALLOWANCES.md`.

Cancellable holiday drafts, Admin removal and fixed allocation summary height are implemented for review on 2026-12-14 for original and demo. Migration 053 and all five audit 043 checks gate the original site's lifecycle commands. See `docs/HOLIDAY_LIFECYCLE.md`. PR #66 was merged after migration 052/audit 042 confirmation and successful full CI.

Department holiday selection, weekday date labels, stable modal updates and per-department shift staffing alerts are implemented for review on 2026-12-14. The user confirmed migration 052 and all five audit 042 checks on 2026-12-14; PR #66 releases the matching original-site UI after CI passes. Apply fixes to both original and demo until the user explicitly stops demo updates. See `docs/DEPARTMENT_STAFFING.md` for review/activation checks.

The holiday entitlement/shared request redesign shipped in PR #64 after the user confirmed migration 051 and all five audit 041 checks. Verify equal country-scoped entitlement, skip/later allocation, Holiday → Low Days → Annual funding, exact-date calendar picking, supervisor self/employee intake, substitutions, late replacement requests, planned holiday conversion/refunds and legacy booking restoration. See `docs/HOLIDAY_TIME_OFF_WORKFLOWS.md`.

The manager demo refresh uses the latest merged production source and a read-only operational snapshot from 2026-12-09. The separate demo project keeps per-browser, per-identity histories and isolated guided practice. See `docs/MANAGER_DEMO.md`; the operational snapshot and copied portraits remain private build inputs.

Migration 050 and all five audit 040 checks were confirmed before PR #62 merged.

The Special Leave weekend and automatic range-copy follow-up requires migration 050 and all five audit 040 checks. Marriage uses green, approved Special Leave preserves rotational weekends, and range copies preserve each team's Lead masks without a selector. See `docs/SPECIAL_WEEKENDS_AND_RANGE_COPIES.md`.

Migration 049 and all five audit 039 checks were confirmed before PR #61 merged on 2026-12-01. Combined rotation edits route to real teams and existing container Lead history remains preserved.

Bounded rotation applications are implemented for review on 2026-12-01. Migration 048 and all five audit 038 checks gate release. Verify October backfill, inclusive ends, range-only copies without edits, weekly Lead coverage, existing future-version review and unchanged November/December data. Migration 047/audit 037 were confirmed applied before PR #58 merged.

Special Leave migration 046 and all five audit 036 checks were confirmed applied before PR #57 merged. The 2026-12-01 follow-up replaces quotas and occasion setup with individually agreed dates and Admin-managed removable leave types. Migration 047 and all five audit 037 checks are required before releasing that follow-up. Recorded leave must retain its original labels, dates and schedule snapshots. PR #56's stable Day Off Type tile layout was merged before Special Leave work.

Phases 0-3 are complete. The project is in Phase 4: Production-Ready Internal Release. The Vercel internal preview is live, and migrations 022 through 027 have been applied. Admin production checks pass in Chrome, Edge, and Firefox. Migration 026 passed audit 014 with email auto-claim disabled and Admin approval required, and migration 027 passed audit 015 for the final sole-Admin and direct-department Lead/Employee boundaries. The Admin-approved self-service account page is active in production, and its public isolation checks pass in Chrome, Edge, and Firefox. Migration 028 and audit 016 are prepared to enforce exclusive Annual eligibility against Weekend, Sick, and existing Annual days. Applying and verifying that guard, the full backup/restore gate, and the first real submission/approval round trip remain open. Phases 5-6 remain intentionally non-blocking for the first production release.

## Phase 0 - Product Foundation

**Status:** Complete

### Scope

- Define the department-based scheduler vision, roles, statuses, and dark compact design direction.
- Establish the vanilla JavaScript architecture and Supabase-backed data model.
- Separate recurring rotations from date-specific schedule exceptions.
- Preserve historical schedules through effective-dated rotation versions.

### Completion Gate

- Product vision is documented in `docs/VISION.md`.
- Technical and visual foundations are documented in `docs/ARCHITECTURE.md`.
- Foundational product and technical choices are documented in `docs/DECISIONS.md`.

## Phase 1 - Core Scheduling Product

**Status:** Complete

### Scope

- Deliver the scheduler grid, coverage indicators, weekly rotations, rotation versioning, and daily overrides.
- Deliver vacation requests, approval impact, balance deduction, and resulting schedule updates.
- Deliver People, Departments, profile calendars, Activity, Settings, and role-aware navigation.

### Completion Gate

- Core scheduling and people workflows operate locally and against Supabase.
- Role-aware application navigation and primary Admin, Lead, and Employee workflows are available.

## Phase 2 - Security, Delivery, and Project Continuity

**Status:** Complete

### Scope

- Connect GitHub, focused branches, pull requests, Netlify previews, and static deployment builds.
- Add living project documentation and repository-specific agent instructions.
- Reconcile Supabase migrations and harden claimed-profile access.
- Verify schema, RLS, RPCs, Admin/Lead/Employee reads, write policies, and browser role boundaries.

### Completion Gate

- Schema and security audits pass.
- Admin, Lead, Employee, and unmatched-account read boundaries pass.
- All 17 rollback-safe write-policy checks pass.
- Browser permission regression checks pass for all application roles.
- `main` is synchronized with the reviewed live project state.

## Phase 3 - Department Rotation Operations

**Status:** Complete

### Scope

- ✅ Add department-wide edit mode to the existing rotation board.
- ✅ Support selecting multiple people, applying saved presets, editing all seven weekday slots, and choosing one effective date.
- ✅ Keep the individual rotation drawer for focused edits.
- ✅ Save all changed profiles atomically through an authorized Supabase RPC:
  `save_department_rotation_versions(department_id, effective_start, patterns_json)`.
- ✅ Preserve history by always creating new effective-dated rotation versions.
- ✅ Permit only Morning, Mid-day, Night, and Weekend in rotation patterns.

### Acceptance Gate

- Admin and Lead can select multiple people, preview their changes, and save them together.
- A successful save creates the expected new rotation versions without rewriting prior history.
- Invalid rotation statuses are rejected.
- A failure for any selected profile leaves the entire operation unapplied.
- Leads cannot edit another department or create prohibited past-dated versions.
- The individual rotation workflow remains functional.

## Phase 4 - Production-Ready Internal Release

**Status:** Current

Feature development normally freezes after Phase 3 while this production hardening phase is completed. The user explicitly requested scoped schedule Analytics on 2026-11-09 and clarified team/profile structure on 2026-11-10; these additions do not close the remaining production gates.

### Scope

- ✅ Replace committed environment details with generated runtime configuration:
  `window.__SPORT360_CONFIG__ = { supabaseUrl, supabaseAnonKey, allowSignup, googleAuthEnabled, prelaunchMode, release }`.
- ✅ Generate production configuration from hosted environment variables and local configuration from ignored `.env.local`.
- ✅ Use Admin-created or invited accounts and hide public account creation when `allowSignup` is false.
- ✅ Provide self-service password recovery without exposing account existence or allowing recovery sessions to load scheduler data.
- ✅ Store new profile photos in a private Supabase Storage bucket named `profile-photos`, with a legacy image fallback until old images are replaced.
- ✅ Add consistent loading, disabled, success, retry, offline, and failure states to every Supabase mutation.
- ✅ Extract pure schedule and permission logic sufficiently to support automated Node tests.
- ✅ Add GitHub Actions for static checks, unit tests, the production build, and demo-mode Chromium smoke tests.
- ✅ Support current Chrome, Edge, and Firefox on desktop. Automated viewport coverage remains 1024px, 1280px, 1440px, and 1920px; mobile remains best-effort.
- ✅ Deploy the reviewed app online for internal preview through Vercel.
- ✅ Apply migrations 022 and 023 for the simplified hierarchy and parent/sub-department lead scope.
- ✅ Apply migration 024, pass audit 012, and verify the live parent-department lead assignment write.
- ✅ Expose parent-department daily-lead cleanup in the Scheduler and complete the production UI round trip without direct SQL.
- ✅ Build the Admin-approved self-service onboarding replacement: name/photo-only submissions, no email auto-claim, and explicit Admin link-or-create review.
- ✅ Apply migration 026, pass audit 014, restore the production prelaunch flags, and verify the public replacement page in Chrome, Edge, and Firefox.
- ✅ Apply migration 027 and pass audit 015 for the sole-Admin and direct-department Lead/Employee boundaries.
- ⏳ Apply migration 028 and pass audit 016 for exclusive Annual eligibility and overlap protection.
- ✅ Apply migration 029 and pass audit 017 for direct rotation edits and atomic individual/department pattern paste.
- ✅ Apply migration 030 and pass audit 018 for explicit weekly Lead choices and Admin-confirmed rotation reset.
- ✅ Apply migration 031 and pass audit 019 for page-level atomic rotation saves, per-person dates, draft previews, and Admin saved-date correction.
- ✅ Apply migration 032 and pass audit 020 for explicit later-version review, scoped Apply onward, and stale-review protection.
- ✅ Add an Admin-only, read-only Role Preview for inspecting department-scoped Lead and Employee interfaces without fake accounts.
- ✅ Refine the existing red/black/white interface with layered glass surfaces, restrained crimson glows, stronger primary actions, and consistent reduced-motion-aware transitions.
- ✅ Refine Team with foldable parent/child departments, Hierarchy/Directory tabs, and authorized drag/menu hierarchy moves using the existing RPC. Document the historical-entry procedure without importing production data.
- ✅ Confirm the existing Admin allowance/remainder fields support manual opening balances without fabricated leave. Current setup skips pre-November 2026 schedules.
- ✅ Build automatic Cairo year renewal with preserved yearly balances, split-year approval deductions, audited manual changes, and protected stale edits; isolated database and browser verification accompanies the implementation.
- ✅ User confirmed migration 033 applied and all five audit 021 checks true on 2026-11-09, including the active Supabase Cron job, clearing the database gate for the matching yearly-balance client in PR #36.
- ✅ Build Admin/Lead-only Analytics with saved shift mix, daily/weekday staffing, monthly dated leave, person totals, accessible SVG charts, and CSV. User confirmed migration 034 applied and all five audit 022 checks true on 2026-11-10, clearing the database gate for PR #37. Production role-scope verification remains open.
- ✅ Team/profile structure is live on Vercel after migration 035 and all five audit 024 checks passed. PR #39 shipped nonassignable containers, automatic titles, and the centered editor. PR #40 grouped Video Unit grids and simplified Scheduler person rows.
- ✅ Low Days, Team Alerts, and Public Holidays shipped in PR #41 after migration 036 and all five audit 025 checks passed.
- ✅ Events, scoped Manager preview, and the Scheduler/Profile/Analytics UI fixes shipped in PR #42 after migration 037 and all five audit 026 checks passed.
- ✅ Scheduler holiday selection, uneven allocation alerts, and worked leave shipped in PR #43 after migration 038 and all five audit 027 checks passed.
- ✅ Daily lead selection, replacement prompts, and individual public holiday shift edits shipped in PR #44 after migration 039 and all five audit 028 checks passed.
- ✅ User confirmed migration 040 and audit 029 passed before merging PR #45.
- ✅ User confirmed migration 042 and audit 031 passed before merging PR #51.
- ✅ Migration 043 and all five audit 032 checks were confirmed before PR #52 merged on 2026-11-30. Country-scoped holidays and signed Annual carry are live.
- ⏳ Verify profile preview sizing, inline country flags, background refresh, prominent Team navigation, negative balance alerts and animated notices after the UI follow-up releases.
- ⏳ Verify the 1 November 2026 Analytics reporting floor and explicit Earlier history opt-in. The Annual diagnosis showed the recorded one-day deduction and correction; user set the investigation aside without a live-data change.
- ✅ Migration 044 and all five audit 034 checks were confirmed before PR #53 merged. Verify the replacement calendar's historical dates and unchanged expiry in production.
- ✅ User confirmed migration 045 and all five audit 035 checks passed before PR #54 merged with passing CI. Scheduler placement filtering, the override-display toggle and quieter profile details are released; production display verification remains open.
- ⏳ Deploy the role-scoped UI and verify Admin, Lead, and Employee boundaries in production.
- ⏳ Complete the first real employee submission and Admin link-or-create round trip in production.
- ⏳ Verify production auth redirects, backup/export procedure, migration log, audit retention, health checks, and rollback instructions.
- ⏳ Repair or bypass the local Docker/WSL blocker so the Supabase Free-plan SQL export can be completed and restored in a test project.
- ⬜ Pilot the production release with one department for five business days before expanding internally.

### Acceptance Gate

- No open critical or high-severity defects remain.
- GitHub Actions checks, unit tests, build, smoke tests, and live role audits pass.
- Storage policies and Admin-created/invitation onboarding are verified in production.
- Error recovery and supported viewport checks pass.
- A current production backup exists and a restore rehearsal has succeeded.
- Monitoring and rollback procedures are confirmed.
- The pilot department signs off after five business days of monitored use.

## Phase 5 - Post-Production Product Expansion

**Status:** Future

### Scope

- Add annual cancellation, rejection comments, and richer request history.
- Add Events as shared calendar items assigned to people, with an explicit prompt before also marking assignments On Ground.
- Add Activity live search and employee, department, date, and action filters.
- Add notifications for request decisions and important schedule changes.
- Add advanced scheduler tools: multi-cell selection, drag-to-fill, copy week, and bulk clear.
- Complete mobile-specific workflows if mobile becomes a supported target.

### Acceptance Gate

- Priorities are validated against production usage and agreed before implementation.
- Each selected workflow has role, failure-state, and regression coverage before release.

## Phase 6 - Scale and Maintainability

**Status:** Future

### Scope

- Split `src/main.js` into stable scheduling, people, requests, permissions, and UI modules.
- Split CSS by stable domain and shared component boundaries.
- Add migration automation, broader integration tests, accessibility checks, performance budgets, and structured observability.
- Split the decision log into individual architecture decision records when the single file becomes difficult to scan.

### Acceptance Gate

- Module boundaries reduce change risk without altering established behavior.
- Automated migration, integration, accessibility, and performance checks run in CI.
- Production diagnostics provide enough structured information to investigate failures.

## Roadmap Maintenance

- Close a phase only after its acceptance gate is completed and recorded here.
- Keep `docs/TODO.md` focused on current and immediately upcoming work.
- Move completed tactical work from `docs/TODO.md` into the relevant phase history rather than allowing it to disappear.
- Update `docs/DECISIONS.md` when scope, release gates, platform support, or technical direction changes.
- Later features do not block the Phase 4 internal production release unless production evidence shows they are required.
