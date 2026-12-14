# Holiday cancellation, removal and stable selection

Apply `supabase/migrations/053_holiday_lifecycle.sql`, then run `supabase/audit/043_holiday_lifecycle_audit.sql`. All five checks must pass before merging the original-site UI. The migration adds lifecycle commands/capability and archived metadata; applying it does not remove any existing holiday or change a balance.

## Check the workflow

1. Scheduler → Add holiday. Enter a name/countries/dates, then **Cancel holiday** or close with ×. Nothing is saved.
2. Repeat and choose **Choose shifts**. Select some eligible shifts. Before saving, **Cancel holiday** or × discards the whole declaration and selections. No entitlement, Annual conversion or schedule changes are committed.
3. Repeat, then **Finish later / skip allocation**. This deliberately saves the holiday declaration and unused entitlement. It remains in Public Holidays and Team → Alerts → Days owed for later allocation.
4. Repeat and use **Save holiday and allocations**. Declaration and selected bookings commit together. If a date becomes unavailable, the transaction saves neither part. Existing allocation continues to use **Save selected allocations**.
5. Scheduler → Public Holidays → **Delete holiday**. Review dates and affected counts, then **Keep holiday** to cancel or **Delete holiday** to confirm. Admin only. Removed holidays disappear from active catalog, choices and Days owed while request/grant identities remain recorded.
6. Upcoming Holiday bookings return to their original shifts; pending Holiday reservations are cancelled. Other Annual or Low Day portions of mixed requests stay unchanged. If planned leave converted from Annual, removing the announcement restores its original Annual source/year and prior pending/approved state once. Taken or worked Holiday days block deletion; these remain protected history.
7. In allocation, compare the grid before selection, after the first selection and after clearing it. The counter is always present and funding stays inside reserved space; the grid, header and rows keep their vertical positions. Scroll/focus and department selections remain intact.
8. Repeat in the separate manager demo. Open Tutorial → Admin practice to try cancellation and removal in isolated practice; exiting restores normal testing work.

## Verification

Unit tests cover read-only draft previews, atomic create failures, Admin-only removal, mixed funding, idempotent original-year Annual restoration and taken/worked guards. Isolated PostgreSQL tests verify matching RPC behavior, private delegates, revoked grants and all five activation checks. Browser tests cover both cancellation steps, close via ×, deliberate Finish later, successful combined save, deletion confirmation/history and fixed grid geometry, alongside the existing request/tutorial suites.
