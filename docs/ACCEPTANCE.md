# Acceptance record

Recorded 11 December 2026 on Apple Silicon macOS with Node.js 26.7.0 and actual
Chromium. The same pinned Linux workflow runs in GitHub Actions.

## Business criteria

| Criterion                                     | Verification                                                                                  |
| --------------------------------------------- | --------------------------------------------------------------------------------------------- |
| Select a real available time                  | Service, date, duration, windows, lunch, buffer, lead time and horizon enforced by the server |
| Display-zone change preserves the appointment | New York to Kyiv with the same UTC instant                                                    |
| Missing / repeated wall times are explicit    | DST gap/fold rejection and before/after offset tests                                          |
| One slot has one reservation                  | Independent worker connections plus 18 HTTP requests: one created, 17 conflicts               |
| Retry does not duplicate a reservation        | Same idempotency key returns the same record and one notification intent                      |
| Failed change preserves the old time          | Conflicting reschedule refuses and rolls back                                                 |
| Successful changes are versioned              | Reschedule releases old interval; stale update refuses; cancel releases current interval      |
| Calendar represents the actual version        | Parsed UTC instants, stable UID, sequence and CANCELLED status                                |
| Email evidence reflects real transport        | Actual loopback SMTP acceptance, separate from reservation status                             |
| Temporary mail failure is recoverable         | Refused connection retains intent, then real SMTP retry succeeds                              |
| Studio data is protected locally              | Generated credentials, private inbox key, session expiry and sign-out                         |
| Customer pages fit phone and desktop          | Public, private management, studio sign-in and information views at 1440, 768, 390 and 320 px |

## Recorded checks

**18 native/domain checks** cover time policy, DST, validation, atomic persistence,
idempotency, buffers, overlap triggers, management capability, stale changes,
staff sessions, iCalendar parsing/folding, restart, independent-connection contention
and actual SMTP failure/recovery.

**17 browser/HTTP workflows** cover the guest journey, calendar download,
18-request contention, replay, reschedule failure/success, capability protection,
cancellation, studio access, local MIME capture, HTTP guards, four responsive
widths and a real recorded walkthrough. One worker; retries disabled.

The fixed browser-test clock is explicitly visible as **1 March 2027**. The
recording is a current test run with synthetic future appointments, not evidence
of past real guests. Normal startup uses the actual clock.

[HTTP contention evidence](evidence/http-contention.json) and
[redacted booking / notification evidence](evidence/booking-evidence.json) record
actual outcomes. Public evidence excludes credentials, management tokens,
session cookies and raw private email bodies. Screenshots and the WebM video are
actual browser captures. The video shows the message list, not capability-bearing
MIME body content.

TypeScript checking, production build, Node syntax checks and full npm audit
passed. The audit found zero known vulnerabilities at the recorded time, not
proof that dependencies or application are flaw-free. Public-tree/history secret
scans and license/private-file checks precede publication.

No public hosting, real external inbox delivery, video-provider integration,
Google/Outlook synchronization, payment, load/SLA or independent security audit
was verified. Tests establish reference behaviors, not production suitability
or a measured increase in the owner's Upwork hire probability.

## Current 1.2 release

**Open Hours 1.2.0** uses a distinct working interface: Studio calendar: session summary, real date availability, explicit time zone and booking lifecycle. Current captures come from the actual local application. [Paired design QA](../design-qa.md) and [implementation CI](https://github.com/SemmAlexx/open-hours/actions/runs/48831608753) record the observations; the original verification below remains historical evidence. The retained 1.0 video shows the earlier name/interface.

18 domain/contract checks and 18 browser scenarios passed on the implementation commit. Synthetic studio; SMTP stays in a local capture process. No real appointment, external mail, payments, video meetings or calendar-provider sync. Calendar files are snapshots.
