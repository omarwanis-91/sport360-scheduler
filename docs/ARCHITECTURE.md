# Architecture

## Current Shape

Scheduler separates official announcement dates from linked individual holiday bookings when rendering its timeline. Shared Requests sanitizes the Person filter against the current accessible roster and resets it on identity changes. Server RLS/RPCs remain authoritative. Demo builds can carry a private, approved access correction; keyword verification returns it and a per-copy revision applies only the specified roles once without resetting testing work.

Sport360 Scheduler is a desktop-first static web application built with vanilla JavaScript, HTML, and CSS. A small Node server serves local files. Supabase provides authentication, PostgreSQL data, RLS policies, and RPC functions.

There is no frontend framework or bundler. A dependency-free Node build copies the deployable static files into `dist/` for hosting.

## Main Files

| Path | Responsibility |
| --- | --- |
| `index.html` | Application shell and asset cache versions. |
| `src/main.js` | UI state, rendering, event binding, permissions, and workflows. |
| `src/styles.css` | Full visual system and responsive layout. |
| `src/supabaseStore.js` | Supabase REST/Auth client and persistence adapter. |
| `src/annualBalances.mjs` | Cairo year calculation, per-year approval preview, and isolated demo renewal/deductions. |
| `src/specialLeave.mjs` and `src/specialLeaveView.mjs` | Special Leave type catalog, date previews, isolated local workflow, type settings and request presentation. Production writes use protected RPCs. |
| `src/timeOff.mjs` and `src/timeOffView.mjs` | Exact-date funding previews, atomic isolated local mutations, shared recipient/request/review/calendar UI, holiday allocation and Days owed. Production uses the private migration 051 ledger and RPCs. |
| `src/analyticsLogic.mjs` | Saved-schedule resolution using the Scheduler's pure helpers, scoped demo snapshots, aggregation, and safe CSV export. |
| `src/analyticsView.mjs` | Native SVG Analytics charts, exact-value inspection, accessible data tables, and dashboard layout. |
| `src/data.js` | Seed/demo state and initial domain data. |
| `src/config.js` | Supabase and application configuration. |
| `scripts/localServer.js` | Local static file server. |
| `scripts/build.js` | Creates the deployable `dist/` directory. |
| `scripts/freePlanBackup.js` | Runs the Supabase Free-plan manual export helper without storing database credentials. |
| `playwright.live.config.mjs` and `live/phase4-role-boundaries.spec.mjs` | Run credential-injected, read-only production role checks in Chrome, Edge, and Firefox without storing passwords in the repository. |
| `scripts/verifyFreePlanBackup.js` | Verifies a manual export folder has the expected files before restore rehearsal. |
| `scripts/phase4LocalVerify.js` | Runs local Phase 4 release checks: syntax, unit tests, build, and demo smoke tests. |
| `test/rotationRpc.integration.mjs` | Runs migrations 029–032 and audits 017–020 against isolated PostgreSQL using a temporary PGlite runtime; verifies authorization, atomic saves, effective-date review, explicit leads, date corrections, and resets without production access. |
| `test/annualRollover.integration.mjs` | Verifies migration 033, year-scoped approval/profile RPCs, history preservation, RLS, stale edits and atomic failures in isolated PostgreSQL. Actual Cron activation is checked by live audit 021. |
| `netlify.toml` | Netlify build, publish, and SPA fallback settings. |
| `vercel.json` | Vercel build, output, and SPA rewrite settings. |
| `supabase/migrations/` | Database schema, RLS, and RPC evolution. |
| `supabase/audit/` | Read-only SQL reports for comparing the live database with repository expectations. |
| `supabase/seed.sql` | Optional starter data. |
| `docs/PRODUCTION_REHEARSAL_REPORT.md` | Records Phase 4 backup, restore, health-check, monitoring, and rollback rehearsal results. |

## Runtime Flow

1. `src/main.js` initializes the data store.
2. `src/supabaseStore.js` uses Supabase when configured and available.
3. Authentication state determines whether the sign-in, self-service onboarding, or application shell is rendered.
4. In prelaunch mode, non-Admin accounts may submit only their name and optional photo to `profile_onboarding_submissions`. This table is separate from `employee_profiles`, so onboarding cannot grant operational access.
5. Admins review pending submissions in People, then explicitly link one to an existing unclaimed employee profile or create a new unassigned employee profile. Existing Admin accounts bypass the holding page and continue into the scheduler.
6. Application state is rendered into `#app` using template functions.
7. Event listeners call workflow functions and persistence methods.
8. Successful writes update Supabase and then refresh or persist local state.
9. Role Preview substitutes an effective role, existing linked profile, and department scope for frontend rendering. Admins choose an actual Lead or Employee in one department. Managers with Lead access choose an Employee and see only the teams they share. A persistent banner identifies the read-only preview. The central mutation wrapper blocks writes and Supabase keeps the original signed-in session.

## UI Structure

The application uses view-level render functions rather than routes. Primary views include:

- My Profile
- Scheduler
- Requests (shared time-off inbox after migration 051)
- Team, one integrated workspace for department context, hierarchy, and people management
- Rotations
- Activity
- Settings

Settings separates Schedule (Public Holidays and Shift Labels) from Role Preview. Preview mode is session-local. Migration 037's `get_scheduler_tools` RPC returns eligible linked Employee profiles and shared teams for Managers with Lead access. Production authorization remains enforced through Supabase RLS/RPCs.

Schedule Settings uses the available width in two columns on wide desktops: staffing spans the left column beside Holiday replacement and Low Days settings, with Shift Labels across the bottom. Smaller screens stack the panels. Consistent inner padding and the separately bounded 560px threshold form keep fields adjacent. Each shift has an explicit on/off checkbox. A zero/zero pair disables the row; positive equal thresholds are accepted and Danger wins.

Migration 054 refines new holiday declarations with normalized country day counts and a private `holiday_person_exceptions` table. Admin sets these before the existing skippable allocation stage. A private locked declaration helper issues only each person's resolved allowance and reconciles planned Annual dates against those units; the public command retains atomic declaration/allocation and delegates unrelated operations. The scoped reader returns allowance metadata and a `holidayAllowances` capability. Existing grants and balances are untouched. The demo uses the matching resolver, snapshot mapping and tutorial lesson. See `docs/HOLIDAY_ALLOWANCES.md`.

Team uses one shared department selection, a collapsible Browse departments section above the content, and prominent Hierarchy/Directory/Alerts tabs. Department browsing stays in normal document flow and is closed initially. The nested list follows stored parent relationships; it does not infer membership or grant access to ancestors or siblings. Selecting a hidden department through the top selector expands its visible ancestors. Directory retains its four existing display modes.

Authorized hierarchy cards can be dragged between Manager, Lead, and Artist rows or moved through their accessible level menu. Migration 035 hardens the existing `update_profile_hierarchy` RPC: Admin or Manager position with Lead access only, within managed teams. A hybrid person's position requires management of every assigned team. The server returns the canonical derived title after a move. Access roles and scheduled Lead shifts remain separate. Employees and read-only Role Preview have no move controls.

`src/profileStructure.mjs` defines leaf-team choices and the nine automatic Video Edit/Motion Graphics/hybrid title mappings for previews and demo mode. Production titles are materialized by migration 035 triggers using full database memberships, rather than recalculated from incomplete RLS-visible memberships. Video Unit and parent departments are nonassignable containers, retained by `departments.is_container`. A read-only preflight detects container-only people before migration; redundant parent memberships are removed only when a valid leaf assignment already exists. Operational schedule and leave records stay intact.

Profile creation uses the Admin-only atomic `create_admin_team_profile` RPC with an internal generated employee code. Existing Admin saves retain the migration 033 stale-balance guard. Manager edits use `save_managed_profile_structure`, locking actor and target, preserving unmanaged memberships, and returning canonical profile data plus visible team IDs and edit permissions. `get_profile_structure_permissions` tells the client when hidden hybrid memberships prohibit a global position change. Direct membership/profile writes remain constrained by existing Admin RLS and new container/title triggers. See `docs/TEAM_STRUCTURE.md` for activation and the access matrix.

Migration 042 adds a private schedule placement preference for people with multiple teams. Combined Scheduler and Rotations views display the person once under Hybrid by default, or under the selected assigned team. Scheduler filters also honor a selected team: a person placed under Motion Graphics is hidden from Video Edit's Scheduler, while Hybrid remains visible in each assigned team. Team, individual Rotations, request review, permissions and lead eligibility continue using actual memberships. An Admin or a Manager with Lead access and scope over every assigned team can save placement with the profile in one transaction. Removing the preferred team or reducing membership to one team clears the preference.

Migration 045 extends the existing read-only placement RPC with `schedulerVisibility`. A visible profile placed in a department outside the viewer's access receives an empty display scope, without revealing the hidden department ID or its memberships. The client applies this scope after its normal authorized member filter; it never grants read or write access. Scheduler holiday date/range actions operate on the displayed people. The private preference table and all existing write guards remain unchanged.

The current setup starts scheduling from November 2026 and skips earlier history. Admin sets recurring Annual allowance and actual current remaining days independently in Edit Profile, without creating historical requests or daily overrides. `docs/BACKFILL.md` documents opening balances and retains optional historical-entry guidance. Migration 033 adds automatic Cairo calendar-year renewal and separate yearly balance records; deployment requires migration 033 and audit 021 first.

`annual_balance_years` preserves each profile/year's allowance and remainder. The existing profile fields mirror only the active year for compatibility with the compact UI. An hourly Supabase Cron job checks for a year change (including Cairo midnight on January 1); `refresh_annual_balances` catches up visible profiles before loading app data if a job was missed or the project was paused. Private helpers lock the profile before the year's row, renew once per year with signed carryover (migration 043 supersedes the original no-carry policy), preserve advance bookings, and record system audit entries. Missing intermediate years are retained when catching up. Browser callers cannot choose a rollover year or invoke the global reset/helper functions.

Annual approval snapshots eligible dates and stores actual `deducted_days_by_year` on the request. Migration 043 adds `charge_year`: new requests explicitly choose a tracked balance year (default Cairo current year) independent of leave dates; legacy null values retain calendar-year splits. Signed remaining balances are allowed. `carried_days` in the ledger and `annual_carried_days` in the active profile distinguish carry from allowance. Admin enters opening 2025-to-2026 carry; subsequent renewal adds the previous year's signed remainder once, retaining advance reservations. A private ledger trigger propagates later prior-year deductions/refunds through subsequent renewed years and updates the active mirror. Worked Annual refunds/reversals use the actual charged year. Profile editing keeps the original year/allowance/remainder stale guard and adds expected carry. See `docs/ANNUAL_CARRY_AND_COUNTRIES.md` for activation and checks.

Admin profile edits use `save_admin_profile_annual` with the displayed year and original allowance/remainder. The server rejects a stale form after a renewal or concurrent current-year deduction. Triggers synchronize the ledger, audit manual adjustments, block unsafe legacy balance writes, and keep future allowances aligned with saved allowance changes without rewriting previous allowances. Remaining balances may become negative and are flagged on profiles. Opening-balance editing remains Admin-only. `src/annualBalances.mjs` mirrors renewal, per-year preview and deductions for demo mode; PostgreSQL is authoritative in production. The app refreshes at a detected year boundary or on return to a tab, deferring while a drawer is open so unsaved edits are not silently replaced.

Right-side drawers handle focused tasks such as shift edits, daily bulk editing, department details, and rotation editing. Profile creation/editing uses a centered blocking modal with a scrim, inert background, focus trap, Escape/Cancel, and separate identity, team/position, access, recurring allowance, and current-year balance sections. Its photo preview uses a fixed 88px square frame with a circular cover crop, independent of the uploader flex direction. Country flags appear beside visible person names; profile choices are Egypt, UAE, KSA. Profile saves refresh authoritative state in the background while keeping the current page and pending form visible, rather than using the startup loading screen. A failed post-save refresh reports that the profile was saved and the rest of the workspace needs refreshing. Internal employee codes are omitted from profile headers. The profile details drawer omits Recent Activity; the separate Activity page retains the audit history. Title is a read-only automatic output. Annual-request review opens as a centered wide modal so its compact team schedule preview and decision impact remain readable across the affected dates. Authorized Scheduler cell clicks open one-time daily overrides directly; Scheduler edit mode remains reserved for staged day-lead changes. Full employee profile and calendar experiences use the main content area.

Scheduler's Override Effects toggle hides only the red manual-override outline and dot. Override records, status colors, left status strokes, interactions and the independent Day Off Type toggle remain intact. Both display buttons use the same centered icon/text layout and red active styling. On means visible with an open-eye icon; Off means hidden with a crossed-eye icon. Display preferences last for the current app session. Negative Annual warnings live in Team Alerts and profile Annual values rather than icons beside person names.

Rotation cells, including empty cells, and person rows open the weekly editor directly. There is no rotation edit-mode or person-selection gate. Choices update the drawer controls and rotation workspace in place without redrawing the application shell. The grid previews Lead immediately and marks changed people. One page-level Save Changes commits the selected department's changed people, including explicit Lead choices and confirmed resets. Copy/paste stages weekday shifts while preserving Lead identities. The former separate Save leads action is folded into this shared save.

Direct rotation saves and department paste use `apply_rotation_patterns`, an authorized atomic RPC introduced by migration 029. It updates a version on the chosen effective date or creates a new one, keeps earlier versions and daily exceptions intact, validates every target and shift, and serializes overlapping saves through profile locks. Clipboard contents are cleared on sign-out and role changes.

Migration 030 adds `save_person_rotation` so one person's weekday pattern and explicit Lead choices save atomically. The red star is a fifth visible choice in each day picker, backed by the existing working-day pattern and weekly lead table; no new stored shift status is introduced. Blank lead slots stay unassigned. Choosing a normal shift clears only that person's lead assignment on that weekday. Department copy/paste continues to carry weekday shifts only.

Migration 031 adds `save_rotation_drafts` for one atomic department commit with resolved per-person dates. The page date affects only changed people unless a personal override is supplied. Drafts live separately from authoritative state, survive navigation and reload in account-scoped session storage, and are cleared on successful save or sign-out. Failed saves retain drafts. Rotation rows resolve Lead at their preview date; saved future patterns use at least their own start date. This avoids both unrelated future lead versions and an older row retaining Lead after a current reassignment.

Migration 032 requires explicit review when versions after the chosen start would supersede an edited person's shifts or Lead choices. Save opens a centered list of the affected people and dates. Keep later versions preserves that timeline; Apply onward replaces later rotation versions only for edited people and merges their explicit Lead choices into subsequent department patterns, preserving other slots and departments. The reviewed version snapshots are checked under locks before any writes; a stale review rolls the whole batch back. Replacement is audited, and source versions being moved are protected from deletion. `save_reviewed_rotation_drafts` is the new client entry point, so clients cannot accidentally send review choices to a pre-migration server that would ignore them. The legacy batch RPC also enforces the review guard.

Admin Saved versions / Correct date stages moving a specific version, with a source-date/pattern stale check and a refusal to overwrite an existing destination-date version. Moving a version later restores the prior Lead slots at its former boundary without replacing other people's slots; redundant Lead boundaries are removed. Moving earlier retains its later Lead continuation. All correction/reset operations remain explicit, audited, and Admin-only; ordinary Lead saves remain current/future and direct-department scoped.

Admin-only Delete Rotation opens an in-app confirmation before `reset_person_rotation` removes all versions for the person and clears references to them in weekly lead patterns. This deliberate full reset guarantees No Template instead of falling back to an older version. Daily overrides, daily lead overrides, requests, balances, identities, and other people's patterns remain untouched; the reset is recorded in Activity.

## Scheduling Model

### Rotations

- Rotation patterns contain seven weekday slots.
- Allowed rotational states are Morning, Mid-day, Night, and Weekend.
- Every rotation version has an effective start date.
- The latest version effective on a requested date is used.

### Daily Overrides

- Overrides belong to one profile and one date.
- An override replaces the rotation-derived state for that date.
- Annual, Sick, On Ground, and booked Replacement Days are daily exceptions. A booked replacement day uses a protected override.
- Clearing an override returns the date to its rotation-derived state.
- Approved vacation requests may materialize vacation days into schedule rows for resolution, but the UI treats them as request-sourced vacation rather than manual overrides.

### Schedule Resolution

For a person and date:

1. Find a matching daily override.
2. Find the newest rotation version effective on that date.
3. Resolve the correct weekday slot.
4. Apply selected public holidays to the selected people and dates. Annual, Sick, booked replacement days, confirmed work, and daily edits explicitly saved against that holiday take precedence. Legacy team holidays keep their previous precedence below daily overrides.
5. Use the rotation result on regular dates and holidays with scheduled coverage. If no rotation exists, show Unassigned.

Migration 036 adds dated holidays and Low Days credits. Migration 038 adds Scheduler → Enter Public Holiday, where Admin can select a date header or an inclusive date range for everyone shown, and toggle individual shifts. Save the named selection as one batch. Saved Holidays supports editing or removing the batch and managing legacy team entries. Selected holidays snapshot the people chosen at save time, so later membership changes do not reassign their dates. Team → Alerts groups actual holiday days off by person and shows unequal totals within each visible managed team.

Admin and scoped Leads select an eligible Scheduler cell and choose Override day off to record Morning, Mid-day, Night, or On Ground. The date must have started in Cairo. The RPC writes the shift and issues one credit per person and date in the same transaction. If the person worked on charged Annual, the RPC returns one day to its original yearly balance and updates the request deduction. Team → Alerts also counts and lists scoped people with negative current and reserved future-year Annual balances. Negative active balances remain flagged in the profile’s Annual value. Team → Alerts shows upcoming bookings and due or overdue credits, and lets authorized viewers choose a regular working day by the deadline. Moving or cancelling a booking restores the prior shift. Employees see their own history and deadlines in My Profile → Low Days.

The calendar and credit tables are private. The read RPC resolves holiday applicability against full memberships, including hidden hybrid memberships, and returns credit history only to its owner or an authorized manager. Migration 039 records the holiday batch on a one-off shift edit, so the Scheduler, Annual eligibility and Analytics agree when someone is scheduled to work during a holiday. Removing a holiday keeps explicit daily shifts. Confirmed worked days still earn replacement credits through Override day off. Replacement-day actions never charge the Annual ledger.

Replacement booking uses a compact month calendar in the drawer, with native disabled dates, dim unavailable cells, and hover/focus feedback only on eligible dates. It retains the coverage preview and selection across month navigation. Migration 044 permits recording an unbooked replacement on a historical working date after the credit reference date and on or before its original deadline, even when the credit is now overdue. The window is not extended. Existing taken bookings stay immutable; team scope, regular-work eligibility, conflict checks, atomic restoration and audit history remain server enforced.

Migration 043 adds Admin-only profile `based_in` (KSA, UAE, Egypt), flag choices, and eligible-country scope in Scheduler holiday selection/review. Country-specific batch saves filter both allocations and the entitlement roster under profile locks; excluded people receive no shortfall credits. Allocations and eligible rosters are snapshots; existing unrestricted batches are unchanged. Scoped calendar reads expose only visible eligible profiles for Team Alerts. Legacy team holidays can also restrict countries.

Migration 040 adds Admin-only holiday entitlements and a Low Days expiry setting. Review Holiday compares the intended days per person with their selected dates and stores one credit for each unallocated day. The batch records the people covered by the review and its expiry period. Holiday credits use the last selected holiday date as their reference. Credits from work use the worked date. Both deadlines use the expiry period when first issued, which defaults to 30 calendar days. Clearing a worked shift with an unused credit removes the credit and restores the prior shift and any reversed Annual deduction in one transaction.

Scheduler → Low Days opens Team → Alerts. Migration 037 adds a private events table, scoped reads, and audited event writes. Admin can create organization-wide or team events. Leads can change events scoped entirely to teams they manage. The Events row below Scheduler date headers and Annual review use the same date-range overlay.

## Main Domain Data

- `profiles`: employee identity, role-related details, compatibility department anchor, leave balance, and optional auth link.
- `annual_balance_years`: scoped per-person/year allowance and remaining balance, including archived years and advance-year reservations.
- `employee_profile_departments`: equal operational department memberships.
- `departments`: organizational grouping and minimum coverage target.
- `statuses`: schedule labels, kinds, and visual metadata.
- `rotation_versions`: versioned weekly schedule patterns.
- `schedule_overrides`: per-person, per-date schedule replacements, including manual daily changes and approved vacation request materializations.
- `vacation_requests`: request dates, status, decision data, and deducted days.
- `department_leads`: daily lead assignments.
- `department_lead_rotation_versions`: effective-dated Mon-Sun default lead patterns by department.
- `user_roles`: application access roles.
- `audit_log`: important operational changes.

Employee profiles also carry `seniority_level`, now simplified to `manager`, `lead`, or `artist`. Department lead scheduling uses department membership plus the weekly/daily lead assignment tables; any current department member can be selected as a day lead. `user_roles.lead` remains the separate authorization role for application permissions.

Weekly lead assignment is edited directly inside the rotation grid through a red star on each eligible person's weekday shift. Once assigned, Lead replaces the underlying Morning, Mid-day, or Night label in Scheduler, Rotations, profile calendars, upcoming-shift lists, and request-impact previews. The underlying rotation remains authoritative for calculations, coverage, leave deductions, and history; Lead is a primary presentation of the existing effective-dated lead assignment rather than a fifth stored rotation-template status.

Parent-department lead assignments use the full descendant department scope. A daily override or weekly lead rotation stored on a parent can therefore resolve to a profile assigned to one of its sub-departments. In Edit daily leads, date headers open a picker that names the saved daily override and the weekly lead that would be restored. Changes are staged until Save. A change that makes a scheduled lead unavailable opens a skippable replacement picker right after saving the shift or request.

## Authorization Model

- The existing Admin account is the sole Admin and can read or manage every operational record.
- Department Leads can read and manage current/future rotations, schedules, hierarchy, memberships, and annual-request decisions only for directly assigned departments.
- Leads can assign currently unassigned profiles to their departments and remove department members, but cannot browse or move profiles assigned only to other departments.
- Employees can read their directly assigned department schedules, rotations, profiles, and hierarchy, create their own annual requests, and update only their own name and profile photo.
- Profile hierarchy (`manager`, `lead`, `artist`) is separate from application access (`admin`, `lead`, `employee`).
- Frontend permission helpers control affordances and visibility.
- Supabase RLS and RPC functions must enforce the actual security boundary.

## Visual Foundation

- Dark charcoal and black surfaces.
- Compact typography and restrained spacing.
- Red reserved for brand actions, selection, warnings, and destructive states.
- The app uses layered translucent black surfaces, toned crimson gradients, white edge highlights, and selective red glows while preserving the core red/black/white identity.
- Shared motion tokens drive hover elevation, press feedback, navigation-triggered staggered view entrances, and drawer/modal transitions. Motion uses transforms and opacity, remains interruptible, does not replay for ordinary in-view updates, and is disabled through `prefers-reduced-motion`.
- The app should feel like a polished operational tech workspace: subtle animated background lines, restrained glows, layered gradients, and satisfying hover feedback are preferred when they do not reduce scan speed or legibility.
- Shift-specific colors remain strongest on icons and compact markers. Related schedule, rotation, profile-calendar, request-impact, and status-choice surfaces may carry a restrained semantic tint capped around 20% so the status is visible without competing with the red/black/white workspace.
- Scheduler timelines and profile month calendars use a shared separated-card rhythm: compact gaps, rounded charcoal cells, subtle white inner edges, and red-only today/selection emphasis inspired by modern calendar dashboards without adopting their blue palette.
- Unavailable states remain quieter than working states.
- Scheduler cells use a restrained semantic tint together with the colored icon and text label; working/non-working structure and warnings remain distinguishable without relying on color alone.
- The Scheduler's Day Off Type control hides the visible contents of off and leave cells while retaining their layout space, hatching, colored rails, accessible names, and details actions. Use visibility rather than removing children from layout so intrinsic grid widths, tile heights and the horizontal scroll position stay stable. Unassigned slots keep their label.
- Weekend, Annual, and Sick surfaces use a quiet diagonal hatch with dimmed content so working shifts dominate the resting scan state, while their semantic left rails remain fully visible without hover. Hover and keyboard focus restore full content clarity. Pending Annual markers appear only on eligible working days. The Scheduler groups visible dates inside compact, closed ISO week bands with week numbers; a quiet Monday seam aligns the rows beneath each band without creating repeated colored arcs.
- Annual eligibility is resolved from the current effective rotation plus daily overrides. Weekend, Sick, and existing Annual days are excluded from request impact, balance deductions, and override writes. The browser prevents zero-impact submissions and approvals, while Supabase rechecks the same constraint at insert and approval time so overlapping requests cannot overwrite protected days.
- Scheduler controls sit outside the horizontal timeline scroller and wrap within the viewport. Shared compact typography and a percentage zoom control keep navigation consistent. The main board omits people/status filters, lead-name subtitles, and the coverage summary row; coverage remains available in date details and Annual approval impact.
- Week boundaries use a 12px inset aligned between Monday cells and their numbered week bands, creating an 18px visible separation versus the normal 6px day gap. Edit daily leads names the staged day-lead tool; ordinary shift cards open one-time overrides directly and do not require that mode.
- Cards are used for repeated entities and focused tools, not every page section.
- Icons and concise status tags carry repeated information.

## Persistence And Security

- Supabase Auth provides user sessions.
- Password recovery uses Supabase recovery emails and a public in-app password update screen. Recovery sessions are marked as pending, cannot load scheduler data, and are cleared after the password changes so the user signs in again normally.
- Profiles may be created before auth users exist.
- Email matching does not claim profiles. An Admin must approve each self-service submission and choose the employee profile relationship.
- The browser uses the public Supabase anon key.
- RLS policies and RPC functions protect privileged operations.
- Service-role keys and private credentials must never enter the frontend repository.
- Unclaimed auth accounts must not receive operational read access.
- Internal `SECURITY DEFINER` helpers must not be directly executable unless they perform their own authorization checks.

## Runtime Configuration

Runtime environment values are not committed in frontend modules. `index.html` loads `runtime-config.js` before the application module and `src/config.js` reads `window.__SPORT360_CONFIG__`.

- Local development: `scripts/localServer.js` generates `/runtime-config.js` from ignored `.env.local`.
- Local development serves `/assets/*` from the source `src/` directory.
- Static builds: `scripts/build.js` writes `dist/runtime-config.js` from deployment environment variables and publishes browser assets under `dist/assets/`.
- Hosted Vercel and Netlify builds require `SPORT360_SUPABASE_URL` and `SPORT360_SUPABASE_ANON_KEY`.
- `SPORT360_ALLOW_SIGNUP=false` hides public account creation for the internal release.
- `SPORT360_GOOGLE_AUTH_ENABLED=true` shows Google authentication after its OAuth client is configured in Google and Supabase.
- `SPORT360_PRELAUNCH_MODE=true` routes non-Admin accounts to self-service profile setup and its holding state.
- `SPORT360_RELEASE` identifies the deployed release; hosted builds fall back to `VERCEL_GIT_COMMIT_SHA` or `COMMIT_REF`.

## Profile Photo Storage

- New profile images are stored in the private Supabase Storage bucket `profile-photos`.
- `employee_profiles.photo_url` stores a stable `storage:profile-photos/<profile-id>/<object>` reference rather than image bytes or a temporary URL.
- Claimed users receive short-lived signed read URLs when application state loads.
- Admins may write any profile folder; other users may write only the folder matching their claimed profile ID.
- Existing data URLs and external photo URLs remain readable as legacy fallback until each image is replaced.
- Prelaunch submissions use the separate private `profile-onboarding-photos` bucket. Users may write only inside their Auth user folder; approved photos remain readable through the linked employee profile.

## Schedule Analytics

Migration 034 adds the read-only `get_schedule_analytics(year, department_id, direct_only)` RPC. It requires an authenticated, claimed Admin or Lead. Admin can select all people or a parent department plus descendants; Lead can select only directly assigned departments and their members. Shared members count once. Admin Lead Preview explicitly requests a direct-only snapshot to avoid inheriting Admin descendant visibility. Employee has neither the navigation nor RPC access. The response omits emails, private notes, request reasons, balances, and out-of-scope memberships.

The RPC returns required schedule fields for one calendar year, including the last effective rotation before the year. The client resolves shifts with existing Scheduler helpers. Month, quarter, and year filters share the scoped yearly snapshot. Custom ranges combine authorized snapshots for each intersecting year and count each overlapping request once. Viewer, role, preview, scope, and year keys and request tokens reject stale results. Mutations, reload, sign-out, and explicit refresh invalidate the snapshots.

Analytics defaults to a client-side reporting floor of 1 November 2026, including denominators, CSV and the monthly leave chart. The explicit Earlier history toggle permits older ranges. Snapshot authorization and stored historical rotations are unchanged.

Charts use native SVG and semantic HTML. Shift Mix counts each working day by its underlying shift, including days assigned to a Lead. People Breakdown keeps its separate Lead count and filters and sorts using current positions on authorized profiles. Unknown days are visible and fully unknown dates are gaps excluded from weekday averages. Manual Annual balance deductions carry no dates. Current memberships define historical scope. See `docs/ANALYTICS.md` for activation and definitions.

## Known Architectural Limits

- `src/main.js` and `src/styles.css` are large and will eventually benefit from modularization.
- There is no automated browser test suite yet.
- Configuration is currently committed directly rather than injected per environment.
- Profile images need a fully verified Supabase Storage workflow.
- Migration application state must be reconciled before production release.
- Loading, offline, and recovery behavior need further hardening.

## Direction For Growth

Prefer incremental modularization over a framework rewrite. Extract a module only when a domain boundary is stable, such as scheduling, permissions, people, requests, or shared UI primitives. Preserve behavior and tests while moving code.


## Transient feedback

Workspace success, info and warning notices expire after six seconds; error notices expire after eight seconds. Up to four notices stack at the bottom right with larger text and padding, a one-time slide/fade entrance, and a short exit. Rendering another view does not replay an existing notice’s entrance. Close buttons remain available. Authentication feedback and in-progress mutation feedback remain available for their existing workflows. Reduced-motion users receive the same feedback and expiry without animation.


## Special Leave

Migration 046 introduced separate requests and protected request-day snapshots. Migration 047 supersedes its country/occasion quota model with a private type catalog and simple person/type/date/note requests. Admin adds types or removes them from future selection. Removal archives a catalog row; it never deletes or renames recorded types, requests or schedule labels. Requests snapshot their type identity and label; pending requests remain actionable after removal. Legacy policy/occasion records remain read-only history, while old policy and occasion-submission RPC privileges are revoked.

New requests do not require country setup, an occasion, an allowance or a counting rule. The selected inclusive date range is recorded on approval. Existing approved dates and overrides are not rewritten by migration 047. Scope, conflicts, row locking, daily-lead replacement and cancellation/restoration remain enforced. Annual and Sick are never charged. Catalog removal shares a row lock with submission; a removed type cannot be selected by a direct API request. Custom and removed statuses remain recognizable to Scheduler, profile calendars and Analytics/CSV. Only the version-2 catalog response enables this client workflow. See `docs/SPECIAL_LEAVE_DESIGN.md` and audit 037 for activation.


## Bounded rotation applications

Migration 048 adds private `rotation_ranges` rows with inclusive start/end dates, seven weekday shifts and optional Lead choices for the source department. Bounded applications overlay ongoing rotation versions only within their dates; a monotonically increasing revision chooses the newest overlapping application. After an end date, prior ranges or ongoing versions resume naturally. Daily overrides, leave and holidays keep their existing higher precedence. The existing `rotation_status_on` helper resolves the same bounds for Annual eligibility and Low Days.

Rotations supports an optional page-level or personal Effective end and an Also apply to range dialog. The latter copies the displayed/pending patterns for selected people, even without edits, into an additional finite range. A range-only draft sets `applyPrimary:false`, so it never writes an ongoing version. Existing future-version review applies to ongoing changes; finite applications do not require replacing later November/December versions. Saved ranges can be edited or removed; full Admin reset removes both ongoing and finite patterns. Pattern precedence is explicit: newer saved ranges take precedence within overlaps.

The new `save_bounded_rotation_drafts` RPC validates permissions, past-date restrictions, patterns, Lead conflicts and expected range snapshots under department/profile locks. It combines legacy reviewed ongoing changes and bounded writes atomically. Reads redact inaccessible source-department IDs and Lead masks while retaining visible profiles' global shifts. Analytics snapshots include only visible, year-overlapping ranges. The previous analytics/reset functions become private implementation helpers; public role boundaries are retained. Client controls are enabled only after the range read RPC is available. See `docs/ROTATION_RANGES.md` and audit 038 for activation.

## Container Rotation Lead Scope

The combined department workspace routes rotation edits through migration 049's `save_scoped_rotation_drafts`. Each person chooses an assigned leaf `leadDepartmentId`; singleton memberships resolve automatically and hybrid choices are explicit. The RPC validates the combined scope and real membership, locks affected departments/profiles in a stable order, then calls the bounded save RPC once per target team within one transaction. The response identifies touched Lead departments so removed boundaries are removed from local state too. Shared person shift patterns remain global.

Migration 049 interprets existing container-saved Lead ranges through private `rotation_lead_team_ids`, exposing only visible eligible `leadDepartmentIds` from `rotation_range_rows`. `inherited_rotation_leads` projects existing container weekly history into visible real teams with opaque source keys; explicit later team versions win. Read projections preserve stored records and date bounds. `get_rotation_ranges` advertises the scoped-save capability; clients disable combined editing until it exists. Analytics returns the same projections. See `docs/ROTATION_TEAM_SCOPES.md` for activation and checks.

## Special Leave Weekends and Automatic Range Copies

Migration 050 changes the private Special Leave date resolver to exclude effective Weekend statuses and reject empty eligible ranges. The request/approval RPCs retain their locks, conflicts and permissions. A guarded migration restores active approved Weekend coverage and marks its original request-day snapshots excluded_weekend; the scoped reader omits those dates while retaining request history. Demo normalization applies the equivalent one-time restoration when prior snapshots are available. Marriage's stable status uses green.

Automatic range copies extend the scoped save RPC with alsoLeadDaysByDepartment. The outer transaction locks all relevant teams/profiles, validates each visible assigned mask, date/pattern and stale snapshot, delegates ordinary edits to the private prior scoped RPC, and writes one copied rotation_ranges row. Private rotation_range_lead_teams rows hold secondary masks and cascade on removal/reset. The read helper projects leadDaysByDepartment only for visible assigned teams; Scheduler, profile and Analytics resolvers use the same per-team mask. The get_rotation_ranges copyLeadTeams capability gates the simplified copy form. See docs/SPECIAL_WEEKENDS_AND_RANGE_COPIES.md.

## Holiday Entitlement and Shared Time Off (migration 051)

The store loads `get_time_off_workflow()` as a capability-gated, role-scoped snapshot. Until that RPC exists, existing Annual/Special/Holiday interfaces remain active. After migration 051, `timeOffView.mjs` owns shared request intake, exact-date selection, decisions, holiday declarations/allocation and Days owed. Supervisors choose self or a managed employee before any new request. Artists select in My Profile; supervisors select in Scheduler. Both preserve ordinary date-range entry.

Six private RLS-enabled tables store dated policies, announcements, person-level grant units, requests, exact funded dates and employee-visible request updates. Authenticated clients use only `get_time_off_workflow` and `time_off_command`; the latter serializes credit operations and locks affected profiles. Partial unique indexes reserve dates and grant/Low Day units. No frontend role choice grants write access.

Approved dates bridge into existing `public_holidays`, Low Days, Annual and Special Leave records, retaining one schedule resolver and existing balance-year/carry/refund logic. Internal child records link to their shared parent and are hidden from duplicate inbox rows. Triggers protect reserved credits, exact approved dates and legacy child APIs. Worked holiday confirmation returns its unit without a new Low Day; restoration refuses a unit already reserved/rebooked. Prior holiday allocations, deadlines, booked shortfall credits and schedule rows are imported without changing Annual balances or stored schedule rows.

Future explicitly planned holiday dates reconcile on announcement. Pending stays pending; approved stays approved with an idempotent refund to the original Annual charge year. Ordinary Annual and completed history are excluded. See `docs/HOLIDAY_TIME_OFF_WORKFLOWS.md` for activation and navigation.

## Independent Manager Demo

`scripts/buildDemo.mjs` creates a separate deployable project from the current production source and a private read-only operational export. `demo/snapshot.mjs` maps database rows, including migration 051 parent/child request links, funding units and restoration snapshots, into the local adapter. Missing workflow tables fail the build. Public assets contain no operational seed; the server-only access endpoint returns the copied baseline after keyword verification. No account/password sign-in is exposed by the demo; operational writes always use the local adapter.

Histories are keyed by browser, snapshot version and identity; older histories remain selectable. Copied portraits use IndexedDB and stable references. The guided Tutorial forks a recoverable practice state and includes the shared request UI's private draft/selection state in Back/Pause/Resume snapshots. It restores the original store and data on exit. Demo hooks are applied to generated assets only; production source has no tutorial or authentication bypass. See `docs/MANAGER_DEMO.md` for refresh, deployment and verification.

## Department Staffing Alerts (migration 052)

`staffing.mjs` validates thresholds and calculates saved/projected counts from the shared schedule resolver. `staffingView.mjs` renders Settings controls and advisory warning/danger rows. Review previews derive affected departments from actual profile memberships intersected with visible leaf teams; a hybrid is counted once per department. Daily Lead responsibility leaves the underlying working shift intact. Team Alerts computes the selected department's saved schedules for an explicit bounded range, initially today through 29 days later; pending requests appear only in review projections.

The private RLS-enabled `department_shift_staffing` table stores optional per-shift warning and danger thresholds. `get_department_shift_staffing` returns only accessible department rules. `save_department_shift_staffing` requires a claimed Admin, validates leaf departments and thresholds, replaces one department atomically under a lock, and audits the save. Missing RPC capability disables persistent Settings until migration 052 is applied. Neither RPC changes scheduling, leave or balances.

The shared request UI updates its existing `.time-off-content` during local modal edits, retaining the modal/scrim identity, scroll and focused control instead of rerendering `#app`. Holiday date-column selection uses only the selected department's eligible people; selections remain person/date keyed across department switches. Demo code updates with an unchanged exportedAt reuse the active browser copy and cached portrait version, rather than starting a fresh baseline.

## Holiday Lifecycle (migration 053)

The holiday form prepares a local preview flow with virtual grants. Its draft lives in the shared UI's recoverable draft object; cancel/close performs no command. `create_holiday` wraps declaration, planned-leave reconciliation and optional allocations in the existing holiday locks and one database transaction. The local adapter mirrors the atomic operation. Selection counters and funding occupy a fixed-height area above the grid.

`holiday_announcements.removed_at` archives an Admin-removed declaration. The scoped reader exposes removed metadata for recorded identity while excluding revoked grant units. The private planner and legacy credit trigger prohibit reusing removed entitlement. Removal releases only active Holiday-funded dates, restores converted planned Annual using existing original-year helpers, updates parent decisions and records events/audit. Other Annual/Low Day portions remain unchanged. Taken/worked history blocks removal atomically. Previous command/reader implementations stay private delegates; clients retain the two public workflow RPCs and receive a `holidayLifecycle` capability. See `docs/HOLIDAY_LIFECYCLE.md`.


Migration 055 relaxes staffing order to Danger ≤ Warning, normalizes disabled and zero/zero rows, and adds the authenticated atomic `save_daily_lead_assignments` RPC. It locks departments/profiles, rechecks scope and dates, validates working availability (excluding On Ground/leave/holiday/weekends), then saves the entire batch without changing shift or leave records. The Lead Assignment modal presents affected dates as columns and people as rows, with per-department selection and stable local redraws. Ordinary daily lead edits still stage into the Scheduler save; replacements save selected dates together and leave skipped dates unresolved. Holiday column actions toggle all eligible displayed shifts. Alerts groups official dates once per holiday and shows compact person/count/date cards with consistent panel padding. See `docs/COMPACT_OPERATIONS.md`.


## Weekly Holiday Planning and Days Owed Workspace

Holiday allocation renders a Monday–Sunday week with previous/next and This week controls. Department membership determines visible context; the independent Assigning filter determines editable grantees. People without grants remain visible as read-only context. Existing person/date keyed selections persist across weeks and departments; Save still uses the existing atomic command. Review calendars are unchanged.

Days owed uses Holiday Days/Low Days tabs, holiday/person/status filters and equal-height planning rows. `holidayPlanningBalance` derives free, pending, booked and used units from the existing ledger without changing it. Main rows state days left to plan, awaiting approval, scheduled or used. Booking dates, pending request links, legacy Low Day booking actions and protected return controls live in a focused detail modal. Scope still comes from the existing production reader and managed profile checks. No migration or new entitlement policy is introduced.

The demo tutorial includes weekly browsing and on-demand booking details. Recoverable UI snapshots include the new workspace filters/detail state, merging defaults for older practice snapshots. Code-only deployment retains the existing snapshot date and browser histories.

Requests separates status controls and the person filter across a wrapping toolbar. Scheduler holiday names occupy a distinct green timeline row beside Events; date headers retain accessible holiday context. The row combines scoped legacy bookings and active declarations, deduplicates names and opens coverage details. Rotation and Scheduler share a session-local Day Off Type eye toggle, hiding only visual off-day contents and preserving rotation edit targets and geometry.

Personal Days owed uses a compact layout with no redundant person/status filters. Container queries prevent narrow embedded ledgers from overflowing at desktop viewport sizes. Time-off request summaries have explicit inner padding. Demo Access retains its native keyboard-operable selector with a two-line name and role/title display; persona switching and saved-copy behavior are unchanged.

## My Profile Tabs

My Profile uses two session-local accessible tabs. Schedule renders the shared identity header, department/position/location facts, Upcoming list and month calendar. Leave & balances uses a bounded two-column dashboard: personal Days owed gets the wider column, Annual balances use compact year cards, and monthly statistics, Special Leave and request history use adjacent panels. The shared Access info card is removed; roles and permissions still come from the same authority.

`timeOffUI.renderProfile` accepts presentation-only part/layout options to place credits and request history independently without duplicating them. A request calendar-picking action always activates My Profile's Schedule tab for an artist. Month, draft, credit funding, scoped records and existing commands survive tab switches; demo practice snapshots include the tab through the normal UI snapshot.


## Holiday-Only Planning and Atomic Daily Saves

Migration 056 changes the private `time_off_plan` so explicit Holiday requests reserve only available grants, regardless of official start, and reject overflow. Planned-holiday matching, late replacement approval, existing history and scoped commands retain their prior protections. The scoped workflow reader adds `holidayOnly` and `automaticDailyWork` capabilities through a private delegate.

`save_daily_schedule_changes` authenticates a claimed Admin/Lead, locks the existing holiday/time-off advisory keys and sorted profiles, checks team/date scope and expected current status, then saves the batch atomically. A Weekend-to-working save inserts one credit with prior override snapshot and configured expiry. Working edits retain that credit; reversion rejects booked/pending credits and delegates protected restoration. Existing worked Annual/holiday restoration stays guarded. `dailyChanges.mjs` mirrors this transaction on a cloned demo state. Specific-date and bulk Scheduler saves use this RPC; recurring Rotations do not.

The shared request grid uses `shiftPresentation` for Lead labels and ordinary divs for read-only context, avoiding disabled-button dimming. Allocation keeps working context readable even when unselectable. Staffing computes strict comparisons for both thresholds, retaining the legacy `dangerAtOrBelow` JSON/database names and stored values. Date markers are compact summaries; Alerts/coverage details group department, shift, counts and thresholds under dates.


## Explicit Demo Refresh and Tutorial Exit

`demo/history.mjs` provides a stable reset generation. On entry, a changed generation removes only prior demo/persona keys, their namespaced drafts/tutorials and known legacy demo tools, then records completion. Routine code updates retain the generation and new work. Tabs running the new entry code reload when another tab changes the generation. A browser already running old code adopts the reset on its next open/reload; there is no remote access to its localStorage. The December 18 refresh uses a SELECT-only export from the existing live schema and current portrait assets, excluding Auth credentials and onboarding/claim records. Pending migration 056 is not applied by export or demo deployment.

Active tutorial coaches and every lesson completion have a visible End tutorial action using the existing `endPractice` restoration path. It removes the practice session and restores the prior saved demo/view; Pause and Chapters still retain resumable practice.


Demo entry is keyword-only. The server verifies the existing keyword hash and returns the copied Admin without calling Supabase Auth. The demo build no longer includes the public Supabase URL/anon key in its access configuration. Its internal persona switcher remains available, and keyword sessions keep their saved state across this code-only update. Former account entry sessions return to the gate; their saved histories remain available.
