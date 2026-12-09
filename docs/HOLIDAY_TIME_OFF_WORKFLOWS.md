# Holiday Days and Shared Time-Off Requests

## Activation

This change targets the original website. It does not reset production data or refresh the separate manager demo.

1. Apply `supabase/migrations/051_holiday_entitlements_and_time_off.sql` in the production Supabase SQL editor.
2. Run `supabase/audit/041_holiday_entitlements_and_time_off_audit.sql`. All five rows must be `true` before merging/deploying the matching application PR.
3. Refresh the app after deployment. The new UI is enabled by `get_time_off_workflow()`; a database without migration 051 keeps its existing interface.

Existing holiday allocations, shortfall bookings, deadlines, Annual balances, rotations and schedule rows are preserved on migration. The opening holiday-window policy inherits the existing expiry setting (normally 30 days); subsequent holiday policies and Low Days settings are independent. Imported holiday shortfall credits appear under Holiday Days instead of Low Days. Legacy Annual and Special requests remain visible in the shared inbox. Internal per-day accounting records do not appear as duplicate requests.

## Declare and allocate a holiday

Admin: **Scheduler → Add holiday**. Enter the holiday name, countries and official date range. An eligible person receives one unit per official date, including their scheduled weekends. A hybrid gets one entitlement, irrespective of membership count. Country eligibility is captured at declaration; changing a profile later does not silently change that grant.

The next window shows the team schedule. Click individual working shifts or **Select day** for a date column. Weekends, existing leave and reserved dates are disabled. **Show dates** changes the allocation calendar without changing official dates. Each selected shift shows its source and each person shows their remaining Holiday Days. Selection uses:

1. Holiday Days for that holiday.
2. Available Low Days within their own original credit window.
3. Annual for any remaining excess dates.

**Save selected allocations** immediately books valid Holiday/Low Days. Annual excess and late holiday replacements stay pending in Requests; they are not silently approved or deducted. The summary shows the split before saving.

**Finish later / skip allocation** saves no shifts. Return through **Scheduler → Public Holidays → Allocate / review**, or **Team → Alerts → Days owed → Assign / review days**. Holiday Days and Low Days remain separate sections with person filtering. Upcoming holiday bookings have **Return day**, which returns just that unit without extending its deadline. A shift's details also link to its request and offer the return action to supervisors. Taken bookings remain protected.

## Request time off

Use **Requests → New request**, a profile's **New request**, or the existing Annual/Special request shortcuts. A supervisor always chooses **For myself** or **For a department employee** first. The employee list contains only their managed people. An artist requests only for themselves.

Choose Annual, Holiday Days, Low Days, Planned holiday leave or Special Leave. Special Leave retains its type dropdown and does not charge Annual/Sick. Choose **From / Through → Use working days in range**, or **Pick from schedule**. The latter opens My Profile for artists and Scheduler for supervisors. Available dates are bright and respond to hover/focus; unavailable cells are dim and disabled. Select nonconsecutive dates if needed, then **Use selected days**. **Cancel selection** restores the selection from before opening the calendar. Removing a date chip removes only that date.

The funding summary shows the exact sources. Where Annual is used, **Charge Annual to year** chooses the balance year, even if the leave dates fall in another year. Negative Annual remains allowed under existing rules. Submit creates a pending request and reserves its exact dates and applicable credit units; balances change only on approval. Eligible historical replacement dates remain selectable within their saved credit windows. Existing taken bookings cannot be moved.

## Review, substitute and cancel

Supervisor: **Requests → Pending → select request**. Review each exact date/source, team shifts, staffing before/after and relevant events. Approve or reject pending days. A partially allocated request retains its already approved dates when its remaining pending dates are rejected.

**Choose substitute dates** is available on fully pending requests. Select the same number of working dates using date entry or Scheduler, then **Approve substitute dates**. The supervisor assigns directly; the artist does not need to accept separately. Original requested dates remain visible and an update appears on the artist's profile. Lead replacement prompts reuse the existing workflow and can be skipped for later daily Lead editing.

**Cancel request** restores unused approved allocations and their original schedule/balance snapshots, or releases pending reservations. Requests containing taken/confirmed-work dates stay in history; future holiday units can be returned individually. Removed Special Leave types remain usable on recorded requests but cannot be selected for new requests.

## Late and planned holidays

**Settings → Schedule → Holiday replacement window** adds a calendar-day policy with **Effective from**. The first official date selects the policy; the deadline is the final official date plus that many calendar days. Existing grants keep their saved deadlines. Low Days keep their separate original work-date expiry rule.

Selecting a holiday replacement beyond its deadline creates a **Late holiday replacement** line with supervisor approval required. It keeps its holiday unit and does not become Annual merely because it is late.

An artist expecting an unannounced holiday chooses **Planned holiday leave**. The form explicitly identifies its Annual fallback. On an eligible matching announcement, future pending dates change funding but remain pending. Already approved future dates keep approval and refund their original Annual charge year exactly once. Ordinary Annual and completed historical leave are excluded from automatic conversion.

## Worked days and history

**Scheduler → assigned holiday shift → Override day off** records work and returns its existing Holiday Day. It does not create an additional Low Day. The original holiday deadline remains unchanged. **Clear Override** restores the holiday only while that returned unit is unused and unreserved. Repeated work confirmation is blocked. Confirming work on Annual continues using the original Annual refund/Low Day mechanism; clearing that work restores its charge and parent request state.

## Verification

Use a safe test profile and verify Admin, scoped Lead and Employee. Check equal entitlement on official weekends, country exclusion, hybrid deduplication, skip/later allocation, a 2 Holiday + 1 Low + 1 Annual split, late replacement, exact calendar dates and supervisor self/employee intake. Test substitution, cancellation/return, removed Special types, planned pending/approved conversion and original-year refund. Confirm another department is inaccessible and read-only Role Preview cannot write. Inspect the calendar after refresh and verify Annual/Sick balances and dates outside the selection.

Local automated checks: `npm.cmd run check`, `npm.cmd test`, `npm.cmd run test:time-off-db`, `npm.cmd run build`, and `npx.cmd playwright test smoke/time-off.smoke.spec.mjs`. The database suite uses disposable PGlite, not production. Its fixture also runs all five activation checks.
