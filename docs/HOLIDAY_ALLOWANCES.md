# Country holiday allowances and person exceptions

Admin sets allowances in the existing Scheduler → Enter Public Holiday / Public Holidays → Add holiday form, before Choose shifts.

1. Enter a name and official date range.
2. Select eligible countries. Each selected country's days default to the number of official dates. Set a whole number from zero to that count when its agreement differs.
3. Optionally expand Person exceptions, tick an eligible person and enter their days. This replaces their country amount for this holiday only. Unticked people inherit their country amount. Unchecking a country removes its people from the exception draft.
4. Choose shifts to preview the declaration. The country summary and the usual department allocation grid show the actual grants. Back to details retains the allowance draft and clears shift selections for a fresh preview.
5. Save holiday and allocations, Finish later, or Cancel holiday. Nothing is written before either save action. Existing Holiday → Low Days → pending Annual funding and late replacement requests still apply.

For example, four official dates can grant Egypt four days, UAE two and KSA zero; one Egypt-based person can have a one-day exception. Intentional differences do not generate missing-day credits or unequal-allocation warnings. Scheduled weekends never consume grants, and hybrid memberships never multiply them. People without a based-in country remain eligible when all three countries are selected and default to the full official range; the exception list identifies this fallback.

Changing the date range updates inherited amounts. A smaller range caps draft amounts at its new length. Browser validation and the protected RPC both reject negative, fractional, excessive, duplicated or ineligible entries. After saving, grants and their original deadlines are snapshots; profile country changes never recalculate them. Existing declarations retain their original grants and amounts. This feature does not edit historical allowances in place.

## Activate the original site

Apply `supabase/migrations/054_holiday_country_allowances.sql`, then run `supabase/audit/044_holiday_country_allowances_audit.sql`. All five rows must be true before releasing the matching client. The scoped workflow reader advertises `holidayAllowances`; clients connected to an older database retain the previous declaration form.

Only claimed Admin can declare allowances. `holiday_person_exceptions` has RLS enabled and no client table privileges. Private helpers and earlier RPC implementations are not externally executable. Profile eligibility is checked under locks and declaration, grants, planned-leave conversion and optional allocations commit in one transaction. Conversion uses only the grants actually issued; excess planned dates keep their original Annual funding. Removal keeps the existing restoration and taken/worked history guards.

## Verify

- Declare four dates with different country counts, one individual override and one zero allowance. Compare grants in the allocation grid and Team → Alerts → Holiday Days, then reload.
- Return to details before saving and inspect the unchanged name, range, country amounts and exception. Cancel and verify no declaration or grants exist.
- Uncheck a country and verify its exceptions disappear; enter more days than the range and verify Choose shifts cannot advance.
- Keep the same person in two departments and verify the grant count appears once. Changing their country after saving must not change issued days.
- Approve two planned holiday dates, then declare one day of entitlement. Only one date converts to Holiday Days and refunds Annual. Removing that holiday restores exactly that Annual charge.
- As Lead/Employee, verify no allowance management controls and no direct table/helper access; scoped exception metadata must not disclose another team's people.

The manager demo uses the same UI and local atomic workflow, keeps existing browser histories, and includes the hands-on Tutorial → Admin → Set country days and a person exception lesson. Snapshot exports made after migration 054 should include `holiday_person_exceptions`; older snapshots have no exceptions and remain valid baselines.
