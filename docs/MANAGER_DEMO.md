# Manager demo

The demo is https://sport360-scheduler-manager-demo.vercel.app. It is a separate Vercel project; the live site and database remain authoritative. The December 18 refresh uses the current read-only production operational snapshot, including 11 profiles, 13 bounded rotation ranges, 60 daily overrides, eight Annual requests and one Special Leave request. Newly introduced holiday/request tables are copied even when empty; no illustrative holiday is inserted into the normal testing copy.

## Entry and saved testing copies

The December 18 request-visibility follow-up includes a specifically approved Lead access correction. Existing active copies ask for the keyword once, retain their current saved key and all operational edits, then apply only the approved role correction once per copy. The reset generation and snapshot date do not change. Fresh copies include the corrected role. Optional private build argument three supplies `{revision,roles:[{userId,role}]}` matching the corrected baseline; identities stay in the server-only baseline, not public source.

- **Keyword only:** opens the copied Admin; use **Demo Access** inside to switch profiles. Account/password entry is removed from the demo. The keyword is readable while typing and is supplied privately when building, never committed.
- Each browser, identity and snapshot version has separate local state. Two managers can use the same link and keyword on their own browsers without sharing changes. Signing into another browser or device does not transfer history.
- There is no automatic two-week reset or expiry. Normal browser storage retains history; clearing site data, private browsing and storage eviction can remove it. Use **Download my testing copy** to keep a JSON backup.
- Ordinary data refreshes keep earlier copies. For the explicitly requested December 18 reset, `demo/history.mjs` uses generation `2026-12-18-live-reset-1` to remove all previous demo copies, persona drafts and tutorial sessions on each browser’s next open/reload. New testing after that reset persists normally; unrelated origin storage is retained.
- Code-only updates with the same snapshot date retain the active browser's saved work and portrait cache. Only an explicit data refresh starts a new baseline. Increment the reset generation only when the user explicitly requests discarding previous testing histories. From December 14, apply fixes to both original and demo until the user says "Stop applying to demo".

## Refresh and deployment

1. Check the latest merged production source and migrations. Obtain an explicitly authorized, read-only operational export shaped as `{exportedAt, tables:{...}}`. Exclude Auth credentials, pending onboarding and claim reservations. Keep the export under ignored `demo-private/` or `work/`.
2. Set `SPORT360_DEMO_KEYWORD` in the build process environment. Run `npm.cmd run build:demo -- <private export.json> [private portraits.json]`. Portraits are an optional map from profile ID to copied data URL, cached once in IndexedDB and referenced by ID in histories; live signed URLs must not become durable demo dependencies. Keyword-only builds require no live Supabase Auth configuration or service-role key.
3. The build creates ignored `dist-demo/`, using the current production `src/`. Its checked integration patches fail if an expected source hook changes. Production files and the normal build are untouched.
4. Run `npm.cmd run check`, `npm.cmd run build`, `node --test test/demoAccess.test.cjs` and `SPORT360_DEMO_KEYWORD=... npx playwright test --config=playwright.demo.config.mjs` after building. The demo tests verify isolated writes, returning histories, private paths and live lesson completion. They use the private local seed; do not attach real state to a PR.
5. Deploy from `dist-demo/` only. Its `.vercel/project.json` is explicitly bound to `sport360-scheduler-manager-demo`. Its `public/` contains code and the entry page; `private/` contains the server-only baseline and keyword hash. Verify unauthenticated private paths are 404 and wrong credentials do not return data. Review a preview before updating the existing demo domain.

The API accepts only the keyword and never calls live Auth. Every operational workflow uses `createLocalStore`; it cannot call production schedule, leave, role or balance RPCs. The keyword returns a copied Admin, not a live Admin session. Original-site authentication is unchanged.

## Guided Tutorial

**End tutorial** is visible inside every step coach, the practice banner and every completion dialog. It restores the saved testing copy and clears resumable practice. **Pause and return to chapters** keeps a resumable lesson. Neither requires Escape.

The December 18 update teaches ordinary daily Save for automatic Weekend-to-work Low Days, Holiday-only allocation without overflow, and strict-below staffing. Date headers show shift/count markers, with grouped date-specific details in Alerts. The subsequent user-requested December 18 refresh replaces the baseline and resets earlier copies once. Pending production migration 056 is left unapplied; the local demo continues to support the updated mechanics.

Open **Tutorial** in the demo sidebar. Chapters progress from orientation and daily scheduling through the shared Requests inbox, Special Leave, rotations, team structure, Low Days, Holiday Days, events, Analytics and Role Preview, with optional Admin setup practice. Select the desired team before starting.

Request lessons cover supervisor self/employee intake, artist profile picking, schedule picking, chosen Annual year, approval/rejection/cancellation, direct substitutes, negative balances and lead replacement. Holiday lessons cover country eligibility, full-range defaults, country day counts and optional person exceptions, skipped allocation, Days owed, Holiday-only dates before/during/after with entitlement caps, late replacement decisions, returned allocations, working an assigned holiday and pending/approved planned-holiday conversion. Dated holiday replacement policy lessons retain existing grant deadlines. These examples are created only in the isolated practice copy.

December 14 adds department selection in allocation and practice lessons for Admin shift thresholds, projected request staffing warnings and department/date-filtered Team alerts. The guide distinguishes Warning below X from Danger at Y or fewer, including zero, and keeps these advisory settings separate for each department.

The holiday lifecycle follow-up adds practice for cancelling an unsaved declaration and reviewing/removing a mistaken holiday. Choose shifts prepares a draft; Finish later intentionally saves it. Saved allocations and declaration creation are atomic. Normal testing histories remain separate from practice and survive code-only updates.

Lessons highlight real app controls and wait for their result. Input steps include **Skip step**, which applies the example action in the practice copy. Result-dependent steps keep the surrounding UI visible; focused explanatory steps can dim unrelated content. **Back**, **Pause**, **Resume**, **Chapters** and **Exit practice** retain the existing recovery behavior. Practice uses its own state, drafts, presets and progress; leaving restores the normal testing copy. Admin lessons clearly identify their temporary practice role.

## User verification

1. Open the demo in two independent browser profiles; sign in and change one shift in one copy. Confirm the other browser and live site retain their original shift.
2. Reload the edited browser and confirm its change remains. Download its testing backup.
3. Open Tutorial and complete shared Requests approval, artist calendar selection, Special Leave, Holiday overflow allocation and Also apply to range. Pause, resume or go Back within a request form; exit practice and confirm normal testing changes are preserved.
4. Check that entry shows only the readable keyword field, rejects wrong keywords and rejects the removed account API method. After entry, use Demo Access to switch Admin/Lead/Employee and verify each copied role and department scope.

Country allowance practice uses the existing holiday declaration form: change a country default, expand Person exceptions and save an individual amount before allocation. Normal testing copies keep their existing grants; code updates enable the new controls without resetting histories. Exports taken after migration 054 should include the private `holiday_person_exceptions` table alongside the holiday tables; older baseline exports contain no such exceptions.

The compact operations follow-up changes lead practice from a dropdown to clickable shift cells and enables Morning alerts explicitly in staffing practice. Settings uses wide-screen columns, holiday column actions toggle select/clear, and Days owed groups official dates once per holiday. Migration 055 is required only for the original database; demo saves use the same validation in its isolated local store.


## Weekly holiday planning and Alerts follow-up (December 14)

Code-only updates include a fitted Monday–Sunday holiday allocation calendar, previous/next week arrows and an independent Assigning filter while showing department colleagues. Draft selections survive browsing. Team Alerts uses Holiday Days/Low Days tabs, holiday/person/status filters and aligned planning rows; View dates opens individual bookings and return actions. Guided holiday allocation practises moving forward/back, and returning an upcoming booking opens its details first. Low Day lessons switch tabs explicitly. The private December 9 baseline and active testing histories stay intact.


The December 15 follow-up adds Requests spacing, the Rotations Day Off Type eye control, a holiday timeline row and compact My Profile credit/request panels. Demo Access uses a name/role-title display over its native selector. Switching acts as that copied persona and can save within the same testing copy; Role Preview is a read-only visibility check. The rotation-edit tutorial practises hiding/restoring off-day labels. No snapshot refresh or history reset accompanies this update.

The December 16 My Profile follow-up separates Schedule from Leave & balances. Guided orientation opens both tabs and returns to the calendar. The wider credit panel, compact Annual cards and adjacent statistics/history panels use the same isolated data and commands. Artist request picking opens Schedule. No baseline refresh or saved-copy reset is required.
