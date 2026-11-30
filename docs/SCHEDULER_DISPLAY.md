# Scheduler Display Controls

Apply `supabase/migrations/045_scheduler_placement_visibility.sql` after migration 044, then run `supabase/audit/035_scheduler_placement_visibility_audit.sql`. All five checks must pass before merging the matching client. This replaces one read-only function; it does not alter memberships, schedules, lead assignments or balances.

## Check the update

1. Scheduler → Day Off Type and Override Effects: both buttons should have centered icon/text with the same spacing. On is red with an open eye; Off is muted with a crossed eye. Day Off Type hides/restores the off-day label and icon without changing tile sizes, column alignment or horizontal scroll position; check all zoom levels. Override Effects hides/restores only the red override outline and dot; status colors and left strokes stay visible. Open a manual shift and verify Clear Override remains available. Navigate away and back to verify the session preferences remain selected.
2. Open a person from Scheduler or Team. Country flags remain; internal codes and the Recent Activity section are absent. Annual values and requests stay available. The separate Activity page retains the recorded history.
3. A person with a negative Annual balance should appear in Team → Alerts and remain flagged in the profile's Annual value, with no icon next to their name.
4. Edit a shared profile → Schedule placement → Motion Graphics. In Scheduler, their row should appear in Motion Graphics and the parent's Motion Graphics group, and be absent from Video Edit and its date coverage list. Choose Hybrid to restore visibility in each assigned team's Scheduler and the combined Hybrid group.
5. Verify the same behavior as a Lead who can access only Video Edit. The display response must not disclose the hidden department's identifier. Team and individual Rotations still list actual members; daily lead headers and selection still recognize the person in both teams.
6. Enter Public Holiday in a filtered Scheduler: a date header or range selects only the people shown. Existing saved holiday allocations remain available for review.
