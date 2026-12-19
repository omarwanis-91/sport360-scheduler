# Holiday-only planning and daily work

Migration: `supabase/migrations/056_holiday_only_and_automatic_daily_work.sql`.
Audit: `supabase/audit/046_holiday_only_and_automatic_daily_work_audit.sql`.
Run the migration, then the audit in Supabase SQL Editor. All five rows must be true before PR #71 merges. This migration adds a daily-save RPC and changes new Holiday planning; it does not rewrite existing balances or requests.

## Check in original and demo

1. **Scheduler → Public Holidays → Assign days:** choose available work dates before, during and after the official holiday. Each selection stays Holiday Days. Once the granted balance is exhausted, another date is disabled. Low Days and Annual balances stay unchanged. After the deadline, Holiday replacement still needs approval.
2. **Requests → Review an Annual/Holiday/Low Day:** department leaders display Lead. Working shifts, Annual, Sick and holidays remain readable; only Weekend is dim. Read-only colleagues remain visible.
3. **Settings → Schedule → Shift staffing alerts:** both headings say Below. With Warning 3 and Danger 2, two people trigger Warning, one triggers Danger, three trigger neither. Disabled/zero pairs remain off.
4. **Scheduler:** relevant date headers show a small shift/count marker. Open date coverage or **Team → Alerts → Shift staffing** for grouped weekday/date, department, shift, count and threshold details. Request/allocation review shows projected counts beneath the affected date.
5. **Scheduler → click a Weekend → select Morning/Mid-day/Night/On Ground → Save Daily Change:** one Low Day appears automatically, including on a future specific date. No separate Override day off button. Edit the working shift and verify the same credit/expiry remains. Return it to Weekend or clear it and verify an unused credit disappears and the prior override returns. Book or reserve its replacement and verify removal is blocked. Weekly Rotations create no credits.
6. **Demo → Tutorial:** complete Holiday allocation, worked-day and staffing lessons. Pause/finish returns to the saved testing copy; another browser's history and live Supabase records stay separate.

Existing mixed Holiday/Low Day/Annual history is preserved. Explicit Planned holiday leave still states that Annual is used until an eligible announcement matches. Working an already assigned holiday returns its own unit rather than minting an additional Low Day. Existing approved-leave and booked-day restoration guards remain enforced.

## Validation

Unit tests cover strict boundaries, holiday caps and atomic local saves. Isolated PostgreSQL/PGlite checks execute migration 056, all five audit rows, before/during/after funding, authentication/team/date checks, stale writes, batch rollback, credit identity and pending-reservation protection. A local regression also checks that working an approved Annual date refunds its original year and propagates renewal carry, and that clearing restores both balances. Browser checks exercise the visible review, allocation, Settings, Alerts and normal daily-save workflows.
