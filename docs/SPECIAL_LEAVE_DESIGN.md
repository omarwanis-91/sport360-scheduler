# Special Leave Design

Status: design discussion; not implemented. User confirmed Settings configuration by leave type/country and allowances per occasion on 2026-11-30.

## Agreed direction

- Marriage, Maternity and Paternity are separate leave types. Annual and Sick balances remain independent.
- Admin configures each type for Egypt, UAE and KSA in Settings: available days and calendar-day versus scheduled-working-day counting. Initial values remain unset until Admin supplies company policy; do not assume statutory allowances.
- Allowance is per occasion (marriage or birth), rather than a yearly renewal. No Annual charge year, carryover or Annual deduction applies.

## Proposed workflow

Use a Special Leave section in Requests, with a type, person, occasion date, requested dates and optional note. Scope employees to their own requests, Leads to their managed teams, and Admin to all profiles. Show the selected country rule, request impact and remaining allowance for that occasion before submission/approval. Track subsequent requests against the same occasion rather than issuing another allowance for every request.

Keep separate policy, occasion and request records, with approval writing typed daily leave exceptions. Approved usage belongs to the occasion ledger; cancellation restores only that usage. Approval and cancellation must never update Annual or Sick balances. Protect conflicting approved leave, prevent duplicate consumption, retain audits, and enforce permissions and allowances in Supabase RPCs.

Integrate approved special leave into Scheduler and profile calendars as unavailable time with its own label. Include it in lead replacement prompts and Analytics as special leave rather than Annual, Sick or unknown data. Country/policy snapshots should preserve the meaning of an existing occasion when Settings or profile location changes.
