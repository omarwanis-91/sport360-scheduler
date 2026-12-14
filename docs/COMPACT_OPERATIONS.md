# Staffing, lead assignment and compact Alerts

Apply migration `055_staffing_toggles_and_lead_grid.sql`, then run `045_staffing_toggles_and_lead_grid_audit.sql`. All five audit rows must be true before releasing the matching original-site client. The manager demo uses the same UI with isolated local writes.

## Settings → Schedule

- Switch each shift's alerts on/off. Disabled shifts have dimmed inputs and are removed on save.
- `0 / 0` also disables a shift. Warning and Danger may be equal; Danger has priority. A blank Warning with Danger `0` still alerts when nobody is working. Danger cannot exceed Warning when both are supplied.
- Each department remains independent. Admin-only writes, RLS and advisory-only warnings are unchanged.
- Staffing sits beside Holiday replacement and Low Days settings on wide screens. Shift Labels spans the width below. Narrower screens stack panels with the same inner padding.

## Holiday allocation

Select day selects all eligible displayed shifts in that date column. Its active Clear day state clears those selections on the next click. A partially selected column fills its remaining eligible shifts first. Other dates and department-only people remain unchanged; shared people keep one selection per date.

## Lead Assignment

After leave or holidays make leads unavailable, one modal shows all affected dates. People are rows, dates are columns and department controls keep teams separate. Click an available shift to choose that day's lead; unavailable people remain visible but dimmed and disabled. One person is selected per team/date. Choices persist when changing departments. Saving selected replacements is atomic; unresolved dates can still be skipped. Underlying shifts, approved leave, holiday allocations and balances are unchanged.

Scheduler → Edit daily leads uses the same grid for a focused date. Weekly rotation restores the normal lead rather than selecting a different shift. Stage leads retains the existing outer Scheduler Save/Cancel workflow, whose save is now atomic too.

The new RPC requires claimed Admin/Lead access, current managed-team scope, allowed dates, eligible membership and available working shifts. It blocks On Ground, weekends and leave. Profile/department locks and shared time-off locks protect the batch; one invalid choice rolls back every assignment. Employees, unclaimed accounts and read-only Role Preview cannot save.

## Team → Alerts

Staffing and Days owed panels have inner padding. Holiday names and official date chips appear once per group. Person cards show available/reserved/assigned counters, booking date chips with a return icon, a use-by date and one action. Low Days show worked, use-by and booked dates. Person filtering and all existing return/request actions remain available. Tutorial lead lessons now use clickable shifts; staffing practice enables its shift explicitly.

## Review checks

1. Save Morning `3/2`, Mid-day `0/0`, Night `1/1` and On Ground off. Reload: Mid-day/On Ground stay off and Night stays active.
2. Set only Danger to `0`; verify a zero-staff date still alerts. Confirm another department's rules are untouched.
3. Inspect Settings at 2300/1600px and 1024px. Verify columns versus stacking, readable fields and padded borders.
4. Click Select day twice in holiday allocation. Verify the displayed eligible column selects and clears without changing another date.
5. Approve three days of a lead's leave. Pick different replacements across those three columns, save, and confirm the original leave and Annual charge remain intact. Skip a date, then fill it later through Edit daily leads.
6. Inspect compact Alerts, person filtering and return-day actions. Run lead/staffing tutorial lessons and verify practice does not change ordinary demo history.
