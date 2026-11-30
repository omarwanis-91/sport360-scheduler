# Country holidays and Annual carry

Production activation requires migration `043_country_holidays_and_annual_carry.sql` and all five true rows from audit `032_country_holidays_and_annual_carry_audit.sql` before the matching client is merged. This change does not publish to or modify the separate manager demo.

## Based in and holidays

Admin edits **Team → person → Edit Profile → Based in** using KSA, UAE or Egypt with flags. Existing profiles start unset rather than guessing a location. Set these before assigning a holiday for selected countries. Managers and employees can read the location; only Admin changes it.

Use **Scheduler → Enter Public Holiday → Eligible countries** before selecting a date, range or person. All three countries means everyone, including existing unset profiles. A subset includes only people whose location matches. Excluded people cannot be selected and receive no shortfall credit. Review Holiday uses the same eligible roster. An Admin can edit countries when reviewing or reopening a holiday; removing eligibility that would remove a booked credit requires cancelling that booking first.

Selected holiday allocations and the review roster are snapshots. A later profile location change does not rewrite a saved allocation. Existing holidays keep their allocations and unrestricted country scope until explicitly edited. Legacy team holidays support country scope in their existing editor.

## Annual opening balances and renewal

Admin edits **Edit Profile → 2026 balance → Carried from 2025** independently of recurring allowance. Changing the carry adds its difference to the form's days-left value. Days left remains directly editable to preserve manually reconciled opening balances and previously taken leave. For example, 15 allowance plus 5 carry gives 20 entitlement. If 8 were already used, enter 12 days left. Do not add that old leave again as new requests.

From 2027, carry is automatic and read-only. Cairo year renewal adds the previous year's entire signed remainder to the new allowance, preserving advance reservations. There is no cap or expiry. A 15 allowance with -2 carried opens at 13 before any next-year reservations. Missing years are renewed in sequence; repeating refresh/cron does not duplicate carry. Current profile fields mirror the active ledger year.

Profiles show a yearly table of allowance, carry, total entitlement and remainder. Negative remainders are allowed and labelled **Negative balance**. Allowance itself stays non-negative. Location and Annual balance/carry changes remain Admin-only, with stale-form protection and auditing.

## Charge to year

**Requests → New Request → Charge to year** defaults to the current Cairo year. Choose a tracked past/current year or next year. All eligible working dates are charged to that selected year, including January 2027 dates charged to 2026. Approval previews the selected year's impact and permits negative results. Existing requests with no explicit charging year preserve their previous calendar-year split and recorded deductions.

After renewal, a later deduction/refund in an older year also adjusts carry and remainder through every subsequent renewed year. This prevents spending the same carried balance twice. Recording work on approved Annual refunds the request's actual charged year; clearing that worked shift recharges the same year, even if it becomes negative. Request dates and schedule eligibility remain independent of the budget year.

## Verification

- Save a UAE profile with allowance 15, carry 5 and remaining 20. Reload and inspect its yearly table. Reopen the editor to confirm all values persist.
- Select UAE only in Holiday mode. Date headers and ranges should select eligible people only; Egypt/KSA cells should be disabled. Review should omit them and Team Alerts should not report them as owed days.
- Request January 2027 leave using Charge to year 2026. Approve it and verify only the 2026 ledger charge, with dated Annual shifts still in January.
- Set a small remainder and approve more eligible working days. Approval should work; the profile should show the negative warning.
- Use `npm.cmd run test:carry-db` for isolated PostgreSQL checks of rollover, advance reservations, prior-year changes, refunds, permissions, stale edits and country credit scope. Production renewal still uses the existing Cron job; do not change production clocks to test it.

No real profile locations, opening carry amounts or existing approved charges are inferred during migration.
