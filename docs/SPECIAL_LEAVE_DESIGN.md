# Special Leave

Status: individually agreed Special Leave with Admin-managed types, implemented for review. Migration 046 and audit 036 passed before PR #57 merged. This follow-up requires migration 047 and audit 037.

## Product behavior

- Requests contain person, Special Leave type, start/end dates and an optional note. There are no allowances, remaining-day counters, country policies, occasions or counting-rule controls. Dates reflect the individual agreement.
- Admin manages types in Settings. Marriage, Maternity and Paternity remain initially available. Custom types can be added. Removing a type archives it and prevents selection in new requests, including direct API submissions.
- Recorded type identities and labels remain stable. Removing a type does not change existing requests or approved schedule dates. Existing pending requests may still be approved, rejected or cancelled. Adding the same label again restores its availability without changing the original history.
- Employees request for themselves; Leads manage their teams; Admin manages all profiles. Only Admin can approve/cancel historical leave. Request notes remain private to owners and authorized managers.
- Approval records the selected inclusive date range, including weekends/holidays in that range. Overlapping leave, replacement days and confirmed work are protected. Special Leave never deducts Annual or Sick.
- Approval keeps the skippable daily-lead replacement flow. Cancellation restores saved shift overrides; saved daily-lead replacements remain as chosen and can be reviewed separately.
- Scheduler, profile calendars, request history and Analytics retain custom and removed type labels. Analytics counts dated Special Leave separately; CSV includes each recorded type.

## Activation and verification

1. Apply `supabase/migrations/047_flexible_special_leave_types.sql`, then run `supabase/audit/037_flexible_special_leave_audit.sql`. All five rows must be true before merging the UI.
2. In Settings > Special Leave, inspect the compact type list. Add a type and remove one. There should be no allowance or counting fields. Removing all types is allowed and blocks new requests until another type is added.
3. In Requests > Special Leave > New Special Leave, choose a person/type/date range and optional note. Confirm removed types are absent, there is no country/occasion setup, and the end date stays at or after the start date.
4. Submit and approve a request. Check its labels in Scheduler and the profile calendar, then inspect Analytics/CSV. Annual and Sick must stay unchanged. A request for an assigned daily lead offers replacement selection or Skip.
5. Remove a type that has approved and pending requests. Confirm the approved calendar stays identical, the recorded request keeps its label, the pending request is still actionable, and only new selection is blocked.
6. Cancel an approved request and confirm its original shifts return. Test Employee own-profile scope, Lead team scope and private request notes. Old recorded requests from migration 046 must remain visible and cancellable.

Migration 047 retains the old policy/occasion tables as read-only history and adds type snapshots to existing requests. It does not recompute approved days or rewrite prior-override snapshots. Obsolete policy and occasion-based submission RPCs lose browser execution access. The frontend enables this workflow only after it receives catalog version 2.

Validation: `npm run check`, `npm test`, `npm run test:special-db`, `npm run build`, and Playwright Special Leave/regression checks. The isolated database test first exercises migration 046, then applies 047 and compares existing requests, shifts, snapshots and Annual/Sick records before and after.
