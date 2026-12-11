# Open Hours

**Current release: [Open Hours 1.2.0](https://github.com/SemmAlexx/open-hours/releases/tag/v1.2.0).** Studio calendar: session summary, real date availability, explicit time zone and booking lifecycle. [Current product captures](https://semmalexx.github.io/open-hours/) · [Design checks](design-qa.md) · [Name and compatibility](docs/NAME_CHANGE.md).

The full application runs locally. Public pages contain actual captures and a clearly labelled historical 1.0 recording. Synthetic studio; SMTP stays in a local capture process. No real appointment, external mail, payments, video meetings or calendar-provider sync. Calendar files are snapshots.


**Local product release 1.2** · [Watch the real product](https://semmalexx.github.io/open-hours/) · [Download release](https://github.com/SemmAlexx/open-hours/releases/tag/v1.2.0) · [User guide](docs/USER_GUIDE.md) · [Released scope](docs/RELEASE_SCOPE.md)

The public walkthrough contains current 1.1 application captures and a separately labelled historical 1.0 recording. Install the full application on your own machine with the prerequisite check, installer and launcher in the user guide.

### Make time for a good conversation.

An original Node.js / React appointment-booking reference. Choose a session,
inspect available times in your zone, confirm a reservation and manage it through
a private link. A separate actual SMTP process captures confirmation, reschedule
and cancellation messages for inspection.

![Actual Open Hours booking page with server-generated availability](docs/images/booking.png)

**Local reference studio, synthetic guests and local SMTP only.** This is newly
built portfolio work, not a past client engagement. No real appointment, payment,
external email delivery, video-meeting link or Google/Outlook synchronization is
provided.

[Watch the actual browser walkthrough](docs/walkthrough.webm) ·
[Acceptance evidence](docs/ACCEPTANCE.md) · [Handover guide](docs/HANDOVER.md)

## Studio Calendar · 1.1

Session, studio date and available starts now sit in one calendar workspace. The calendar enables only dates returned by real backend availability. Selecting another date clears the old time; an accessible Studio date select remains available. Other IANA zones show their local dates beneath times. Booking, private management, rescheduling, cancellation, calendar export and local SMTP evidence retain the original backend behavior. [Paired design QA](design-qa.md).

## What works

- Three session lengths, New York working windows, lunch break, 15-minute buffer,
  two-hour lead time and a 28-day booking horizon, all enforced by the server.
- IANA time-zone display and exact UTC instants. Ambiguous or nonexistent local
  times are refused explicitly instead of silently choosing a DST interpretation.
- Atomic reservations with SQLite transactions and database overlap triggers.
  Independent-connection contention and concurrent HTTP requests are tested.
- Request idempotency: an unchanged retry returns the same booking without another
  reservation or notification. Changed details under the same key are refused.
- Private, HMAC-derived management links; versioned reschedule/cancel actions.
  An unsuccessful change preserves the old time; stale changes are refused.
- Generated studio credentials, scrypt verification, hashed sessions, HttpOnly /
  SameSite cookies, session expiry and server-side sign-out.
- Persistent notification outbox with bounded retries, distinct from booking
  status. Nodemailer sends actual MIME messages and calendar attachments over
  loopback SMTP to the independently running local inbox.
- UTC iCalendar snapshots with stable UID, sequence and cancelled status. They are
  downloadable files, not live calendar subscriptions or automatically synced invites.
- Responsive booking, management, studio ledger and captured-message views.

![Actual confirmation and local SMTP receipt](docs/images/confirmed.png)

## Run

Verified with Node.js **26.7.0**, npm 11+, Apple Silicon macOS and Linux x64.
Dependencies are pinned in the lockfile. No API key or cloud account is required.

```sh
npm ci
npm run build
npm start
```

Open **http://127.0.0.1:8801**. The launcher owns the app and local SMTP inbox and
refuses occupied ports. Ctrl-C stops both processes. It uses 8801 for the app,
8802 for the internal protected inbox API and 1026 for local SMTP. All listeners
bind to 127.0.0.1. Emails never leave the local capture process.

For **Studio desk**, read the generated access code from
`.artifacts/runtime/staff-access.txt` on your own machine. The value is private,
not a published/shared demonstration password. Never commit that file, capability
keys, databases, real guest information or raw message bodies.

Normal startup uses the actual clock. Browser tests/recordings use an explicitly
labeled fixed clock, 1 March 2027, for repeatable examples. UTC dates in a selected
display zone may fall on a different calendar day from the New York studio date.

## Inspect the outcome

1. Choose a session, display zone, studio date and available time.
2. Use synthetic contact details such as `guest@example.invalid` and confirm.
3. Refresh the receipt to see whether the local SMTP inbox has accepted the message.
   A reserved appointment remains reserved even if mail is temporarily unavailable.
4. Download the calendar snapshot, reschedule, and explicitly confirm cancellation.
5. Sign into Studio desk to inspect appointment versions and captured SMTP messages.

The original interval is released only after a successful reschedule or cancel.
The management URL is a bearer capability: anyone with the link can change that
booking. It is kept in the browser fragment and request bodies, not a GET query.

## Verify

```sh
npm test
npm run build
npx playwright install chromium
npm run test:e2e
npm audit
```

The native tests include actual loopback SMTP and independent worker connections.
The browser suite starts a fresh isolated workspace and owns its processes; stop
a manual instance first. Linux CI uses `playwright install --with-deps chromium`.
The final browser test records an actual walkthrough into ignored `.artifacts`.

- [Acceptance criteria and recorded results](docs/ACCEPTANCE.md)
- [Architecture and consistency model](docs/ARCHITECTURE.md)
- [Client handover and production gaps](docs/HANDOVER.md)
- [Security boundary](SECURITY.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)

Source data and private keys persist in ignored `.artifacts/runtime`. A complete
local recovery needs both database files and the capability/credential files.
No production deployment, real-world delivery rate, calendar-provider acceptance,
revenue, client testimonial or conversion improvement is claimed.

Original repository code and demo recordings are MIT licensed. Installed upstream
libraries retain their own licenses.
