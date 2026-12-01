# Special Leave Weekends and Automatic Rotation Copies

Status: implemented for review. Apply migration 050 after 049 and pass all five audit 040 checks before merging the client. The independent spacing/alignment PR #60 remains separate.

## Special Leave

Marriage Leave uses green in Scheduler and profile calendars, leaving purple for Night. Marriage, Maternity, Paternity and custom Special Leave types preserve each person's scheduled weekends. Weekend means their saved rotation/daily Weekend status, so someone working Saturday can still take Special Leave that Saturday. A date range containing only scheduled weekends cannot be submitted. There are no entitlements, quotas or balances for Special Leave.

Submission previews and approval use the same rule. Approval rechecks the schedule under the existing locks. Existing leave, replacement days and confirmed work retain their conflict guards. Annual and Sick balances stay separate. Cancelling approved Special Leave restores only its active recorded dates and never changes preserved weekends.

Migration 050 corrects active, approved Special Leave that previously covered a recorded Weekend. It restores the prior Weekend override, or removes the Special Leave override to reveal the underlying rotation. It checks the linked request/status/note before changing a row and retains the original snapshot with excluded_weekend=true. The request remains recorded, its charged dates exclude those weekends, and a system audit entry records the correction. Cancelled historical requests are retained. The migration does not change Annual or Sick balances.

## Also apply to range

The copy dialog asks only for dates and people. It copies weekly Lead assignments for every actual team in the selected scope automatically, including different weekday assignments for a hybrid. Pending edits are included. A leaf-team copy affects that team's Lead choices; a combined Video Unit copy includes both teams. Shared person shifts remain global.

The Lead team selector remains in the rotation editor, where it chooses which team's actual weekly Lead assignments you are changing. It is not a profile access Role or hierarchy position. It is absent from the copy dialog.

One copied range owns its global pattern plus any additional team masks. Editing the primary team's mask retains the other masks. Removing the range or resetting the person's rotations removes the linked masks atomically. Date limits, role scope, stale-range protection, conflict checks and unchanged November/December history remain enforced.

## Release checks

1. Apply supabase/migrations/050_special_leave_weekends_and_range_copies.sql and run supabase/audit/040_special_weekends_and_range_copies_audit.sql; all five rows must be true.
2. In Requests > Special Leave, select a range spanning that person's weekend. Preview and approve it. In Scheduler and My Profile, inspect green Marriage Leave on eligible dates and ordinary Weekend cells on off dates. A weekend-only request must be disabled.
3. Inspect an older approved Special Leave spanning weekends. The weekends should be restored while the request remains in history. Cancel it and check that the prior non-weekend shifts return without touching weekends or balances.
4. In Rotations > Video Unit > Also apply to range, check that there is no Lead team dropdown. Copy a hybrid with distinct Lead weekdays in each team. Inspect both leaf departments and Scheduler, then remove the copied range and compare dates outside its bounds.
5. Stage an ordinary edit and an additional copy, then save. Both applications must be atomic; stale data or an invalid team must retain the draft and write nothing. Test Lead/Employee boundaries and read-only preview.
