# Shared email delivery

The shared `EmailService` chooses delivery in this order:

1. Use an active, complete SMTP configuration belonging to the selected company.
2. If there is no usable company configuration, use the platform's Spring `JavaMailSender`.
3. If neither is configured, fail visibly. Never silently discard mail or mark a no-op as sent.

Another company's SMTP account is never selected as a fallback. A delivery attempt that fails using a configured company account is not automatically repeated through platform SMTP; an ambiguous SMTP failure could otherwise duplicate mail.

Platform configuration supports both existing `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD` variables and `SMTP_*` equivalents. Explicit `SMTP_*` values take precedence. Standard Spring configuration overrides remain available. Credentials stay outside Git and are not copied into company database rows.

The From address follows the selected delivery source. Company SMTP uses its configured From address, or its SMTP username when From is blank. Platform SMTP uses `app.mail.from` if specified, otherwise the platform SMTP username.

Scheduled attendance reports, password reset emails, and other callers of `EmailService` use the same readiness and delivery rules. Attachment messages retain their report filename and contents. A SENT result means the configured SMTP transport accepted the message; it does not guarantee inbox placement.

The schedule's existing once-per-day semantics are unchanged: an already-recorded failed run is not automatically resent that day. Any production resend needs a deliberate, approved retry to avoid duplicates. This change does not reset schedules or send historical messages.

## Retry failed attendance reports

Attendance → Report Schedules shows a **Failed deliveries** section with **Retry failed report**. Confirm the displayed period and current recipients before choosing **Retry now**. Changing a schedule's time does not resend an earlier attempt. Retry leaves the send time, frequency, enabled state, and selected company unchanged; explicitly retrying a paused schedule does not enable it.

Only a fully `FAILED` run is eligible. `SENT`, `PARTIAL`, and `RUNNING` attempts are not retried by this action. A stale attempt token or concurrent request is rejected. Both scheduled and manual deliveries atomically claim the row as `RUNNING` before generating or sending email. A timeout or interrupted worker must be investigated before any further attempt; there is intentionally no automatic takeover of a possibly-sent message.

The repeatable `R__attendance_report_schedules.sql` migration adds nullable `last_run_from` / `last_run_to` fields. New attempts preserve their original report period even if cadence is edited later. For older failed runs without these fields, the UI explicitly identifies the period as inferred from the original run date and current frequency; verify those dates before retrying. Manual retry uses the schedule's current active recipient selection, not a historical recipient snapshot.

`POST /api/attendance/report-schedules/{id}/retry?companyId=...` accepts `{ "expectedLastRunAt": "<lastRunAt returned by list>" }` and returns the refreshed schedule. Existing schedule-management roles, selected-company permissions, and tenant checks apply. SMTP acceptance is reported as `SENT`, not a guarantee of inbox placement. An uncertain prior SMTP failure can still represent a delivery; the confirmation asks users to check recipients' inboxes before retrying.
