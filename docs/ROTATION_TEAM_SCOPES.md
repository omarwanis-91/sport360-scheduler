# Combined Rotation Team Scope Fix

Status: ready for review after migration 049 and five audit 039 checks. PR #60 contains the independent name-spacing/button-alignment fix.

## Cause

The combined Video Unit workspace previously used the container ID for weekly Lead choices. Individual department schedules read their actual team IDs, so a Lead could appear in the combined rotation grid but disappear in Video Edit or Motion Graphics. Person shift patterns were global, so their normal shifts could still agree while Lead presentation disagreed.

## Corrected behavior

- Video Unit is a combined workspace. New saves route each person's Lead choices to an assigned real team, using one atomic server transaction across all affected teams.
- A person in one team is routed automatically. For a hybrid, choose Lead team in the rotation editor or Also apply to range dialog. Save or undo pending edits before changing that team. Shifts remain global to the person; the other team's Lead choices remain unchanged. Repeat for the other team when both need an edit.
- Combined rows show a Lead when the person is a Lead in any of their teams in that view. Individual rows show only that team's Lead choices.
- Already-saved container ranges resolve within their original inclusive bounds for the person's assigned descendant teams. Old container weekly Lead history is projected into those teams; later explicit team versions take precedence. No existing rows, leave or balances are rewritten by migration 049.
- Scoped Lead/Employee readers receive only eligible team IDs and visible Lead identities. A hidden container ID and unrelated teams remain redacted. Analytics uses the same scoped projections.
- Merely entering Effective start/end changes the destination of subsequent edits. It does not apply unchanged people. Use Also apply to range, select the people, Stage range, then Save Changes for an unchanged-pattern backfill.
- A source template starting after the page date is labelled Not active on page date. It becomes actual earlier history only after a dated application is saved.

## Release checks

1. Apply `supabase/migrations/049_rotation_team_scopes.sql` after 048. Run `supabase/audit/039_rotation_team_scopes_audit.sql`; all five rows must be true.
2. In Rotations, choose Video Unit and October 1, 2026. Check existing Yasser/Omar ranges against Video Edit and Motion Graphics. Only people who already have an October version/range have actual October shifts.
3. Check Scheduler in October for the same Lead choices. Annual, Sick, public holidays and daily Lead overrides retain their existing precedence. Compare November/December before and after.
4. Stage a Video Edit Lead and a Motion Graphics Lead for the same weekday in the combined workspace. Both must remain visible and save together.
5. Open a hybrid in Video Unit. Choose Lead team, edit and save; check that their other team's Lead choices remain intact. Also apply to range offers the same explicit team selection.
6. Test a Lead within their directly managed team and an Employee. Other teams, historical edits by Leads and all Employee writes remain denied.

Validation covers legacy container reads, October boundaries, later-history preservation, scoped reads, team routing, transaction rollback, hybrid independence, Analytics, and unchanged leave/balances.
