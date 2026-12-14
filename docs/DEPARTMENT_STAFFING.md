# Department holiday allocation and shift staffing alerts

Apply `supabase/migrations/052_department_shift_staffing.sql` to the original project's SQL Editor, then run `supabase/audit/042_department_shift_staffing_audit.sql`. All five checks must be true before merging the corresponding frontend. The migration adds private settings only and does not rewrite holidays, schedules, leave requests or balances.

## What to inspect

1. Scheduler → Public Holidays → Allocate / review. Choose a department. Select a cell and a date header: only that department's eligible shifts are affected. Switch departments and return: prior selections remain. A hybrid's same date is shared across their actual teams and is saved once. The summary includes all selected departments. Select while scrolled: the modal and scrim stay in place and scroll/focus remain stable.
2. Holiday allocation headers and official dates show weekdays, month and year. Public Holiday lists, request date chips/reviews, allocated dates and replacement deadlines also show weekday labels. Inputs retain ordinary date-picker values.
3. Admin → Settings → Schedule → Shift staffing alerts. Select a department. Enter Morning warning below 3 and danger at or below 1, then save. Two Morning staff produce Warning; one or zero produce Danger; three produce no alert. A blank threshold disables that severity; zero is valid. Danger must be lower than warning when both are configured. Other departments retain their own rules. Repeat for Night, Mid-day or On Ground as needed.
4. Requests → review pending Annual, Holiday Days, Low Days or Special Leave. Check the department and shift labels, weekdays and before → projected-after count. A shared member's absence can warn in both actual teams, within the reviewer's access. Unrelated teams must not appear. Existing saved shortages remain visible during review; pending absences remove each person once. Warnings advise and approval remains available.
5. Holiday allocation displays the same projected warnings before saving, across all selected people/departments. Valid holiday and Low Day allocations book immediately; Annual overflow remains pending and is reviewed separately.
6. Team → select a department → Alerts → Shift staffing alerts. Initially shows the next 30 days; select another range up to 366 days. Counts use saved schedules, including approved holidays/leaves, rather than pending requests. Selecting a parent/all teams lists department-labelled warnings separately. Fully unknown dates produce no invented staffing count; partial unknown schedules are disclosed.
7. A Lead can read their own department rules/alerts but cannot change system thresholds. An Employee cannot save thresholds. An unmatched account and anonymous access cannot read settings. RLS/RPC guards enforce these boundaries.
8. Demo: repeat the same controls at the manager-demo link. Changes remain local to each browser. Reload after a code update: existing work is retained. Tutorial practice and its thresholds stay separate from the normal testing copy.

## Counting

Counts use the actual scheduled working shift. Daily Lead is a responsibility and remains counted in its underlying shift. On Ground has a separate rule. Each profile is counted once per actual department, independent of presentation placement. This is planned staffing, not attendance or hours. No default thresholds are imposed; Admin chooses the department's requirements.

## Verification

`npm.cmd run check`, `npm.cmd test`, `npm.cmd run build`, `npm.cmd run test:time-off-db`, and the demo browser suite verify logic, database boundaries, rollback, unchanged balances, department allocation, modal identity/scroll, projected review warnings, saved Team alerts, settings isolation, history retention and tutorial recovery.
