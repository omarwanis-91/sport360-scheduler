# Special Leave Design

Status: implemented for review; production activation requires migration 046 and all five audit 036 checks. User confirmed Settings configuration by leave type/country and allowances per occasion on 2026-11-30.

## Agreed direction

- Marriage, Maternity and Paternity are separate leave types. Annual and Sick balances remain independent.
- Admin configures each type for Egypt, UAE and KSA in Settings: available days and calendar-day versus scheduled-working-day counting. Initial values remain unset until Admin supplies company policy; do not assume statutory allowances.
- Allowance is per occasion (marriage or birth), rather than a yearly renewal. No Annual charge year, carryover or Annual deduction applies.

## Implemented workflow

Use a Special Leave section in Requests, with a type, person, occasion date, requested dates and optional note. Scope employees to their own requests, Leads to their managed teams, and Admin to all profiles. Show the selected country rule, request impact and remaining allowance for that occasion before submission/approval. Track subsequent requests against the same occasion rather than issuing another allowance for every request.

Keep separate policy, occasion and request records, with approval writing typed daily leave exceptions. Approved usage belongs to the occasion ledger; cancellation restores only that usage. Approval and cancellation must never update Annual or Sick balances. Protect conflicting approved leave, prevent duplicate consumption, retain audits, and enforce permissions and allowances in Supabase RPCs.

Integrate approved special leave into Scheduler and profile calendars as unavailable time with its own label. Include it in lead replacement prompts and Analytics as special leave rather than Annual, Sick or unknown data. Country/policy snapshots should preserve the meaning of an existing occasion when Settings or profile location changes.

## Setup and verification

1. Apply `supabase/migrations/046_special_leave.sql`, then run `supabase/audit/036_special_leave_audit.sql`. All five checks must pass before merging/releasing the matching UI. Existing Annual and Sick records are not rewritten.
2. Admin: open Settings → Special Leave. All nine country/type policies start unconfigured. Enable a policy, set days per occasion and choose calendar days or scheduled working days. Saving a policy changes only new occasions.
3. Open Requests → Special Leave → New Special Leave. Choose person, type, marriage/birth date, leave range and optional note. Employees can request only for themselves; Leads can also request for their managed teams. Reuse an existing occasion for split requests.
4. Check the live allowance/used/request/remaining preview. Calendar counting includes weekends and public holidays. Working-day counting excludes them unless a holiday shift was explicitly restored to work. Existing leave, replacement days and confirmed worked-day credits block conflicting ranges. One request can cover up to 366 calendar dates; longer allowances can be split.
5. Admin or scoped Lead: open a pending request, inspect coverage, approve or reject. Approval recalculates eligibility and quota under locks. Only approved requests consume allowance; pending requests do not reserve it. Assign replacement daily leads when prompted, or skip and return to Edit daily leads later.
6. Inspect typed labels in Scheduler and profile calendars. Special Leave is unavailable time and cannot be cleared or converted into worked-day credit through ordinary shift editing. Analytics shows Special Leave separately in the people table, staffing tooltip, monthly leave chart and CSV (CSV separates all three types).
7. A manager can cancel an approved request from its detail drawer, restoring the saved shift overrides and occasion allowance. Saved daily-lead replacements remain as chosen; review them separately after cancellation. Employees can cancel only their own pending requests. Only Admin may approve/cancel past leave. There is no direct date editing: cancel and resubmit against the same occasion.
8. Open a person's full profile → Special Leave → View requests to inspect occasions and history. Request notes and occasion allowances are visible only to the owner and authorized managers; approved status labels remain visible in permitted schedules.

`npm run test:special-db` runs migration and audit checks against isolated PostgreSQL. Unit and browser checks cover counting, snapshots, split limits, conflicts, role scope, decisions, restoration, Analytics and Annual/Sick isolation. No live data is required.
