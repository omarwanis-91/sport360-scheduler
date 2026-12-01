# Rotation Ends and Additional Ranges

Status: implemented for review. Apply migration 048 and pass all five audit 038 checks before merging the UI.

## Optional effective end

In Rotations, set Effective start and optionally Effective end above the grid. Changed people inherit those page dates. In a person's editor, a personal Effective start/end can override them. An end date is inclusive and must be at or after the start. Leave it blank for an ongoing version using the existing future-version review.

A finite application changes only the selected dates. It does not replace ongoing versions, create manual shift overrides, alter leave, or recalculate Annual balances. After its end, the saved rotation underneath resumes. Daily exceptions and daily Lead overrides remain first. Newer saved finite applications take precedence inside overlapping dates.

## Also apply to range, including no edits

1. Open the required department in Rotations. The grid is the source pattern, including any pending edits.
2. Click Also apply to range above the grid, or use the same action inside a person's editor for that person only.
3. Choose From and Through dates and the people to copy. Click Stage range.
4. Review the marked people and dates, then click Save Changes. Staging itself writes nothing.
5. When there are no ordinary edits, only the additional range is saved. If ordinary edits are already staged, both applications save atomically.

For October backfill, choose October 1 through October 31. November and December's saved ongoing versions remain unchanged. Weekly Lead choices are copied with the displayed pattern and expire with the range; daily Lead overrides and leave remain intact. If a range already began, a Lead edits its remaining dates as a new bounded application; the earlier dates remain unchanged. Admin can backfill; Leads remain restricted to their directly managed teams and dates that have not passed.

## Saved ranges

Open a person in Rotations and expand Saved date ranges. Edit adjusts that application and promotes it to the newest precedence within its bounds. Remove reveals the prior saved schedule; it does not erase ongoing versions or daily exceptions. An existing range needs an end; remove it before returning to an ongoing-only configuration. Full Admin Delete Rotation/reset includes temporary ranges too.

## Activation and checks

- Apply `supabase/migrations/048_bounded_rotation_ranges.sql` and run `supabase/audit/038_bounded_rotation_ranges_audit.sql`; all five checks must be true.
- Copy an unchanged pattern to October. Compare November/December before and after, including daily shifts, Annual/Sick and daily Leads.
- Edit one weekday with an October end. Inspect the first/last date and November 1 in Scheduler, My Profile and Analytics with Earlier history enabled for October.
- Copy a pending edit to a second range, then save. Both applications must use that pending pattern. Undo/discard before saving must write nothing.
- Edit/remove a saved range and test an overlap. The newest application wins only within its selected dates, and removal reveals the saved baseline.
- Verify Lead cannot backfill or select other teams, Employee has no edit actions, and Role Preview blocks all writes.
- Concurrent range changes must reject stale saves rather than silently replace a changed application.

Validation includes pure resolution tests, isolated PostgreSQL RPC/audit checks, and Chromium coverage of new and existing rotation workflows. Production writes use the new bounded-draft RPC, so an old server cannot silently ignore an end date.
