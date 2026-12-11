# Architecture and consistency

```mermaid
flowchart LR
  Guest[React booking / private management] -->|loopback HTTP / CSRF| API[Node application]
  API --> Schedule[Temporal / server policy]
  Schedule --> DB[(SQLite booking / event / outbox)]
  DB --> Sender[Bounded notification sender]
  Sender -->|actual loopback SMTP| Inbox[Independent local SMTP capture]
  Inbox --> MailDB[(Private captured MIME)]
  Staff[Authenticated studio desk] --> API
  API -->|private internal inbox key| Inbox
  API --> ICS[Downloadable calendar snapshot]
```

The studio has one host. Its policy defines IANA zone, weekdays, working windows,
duration, buffer, lead time and horizon. Slots are generated from local wall time,
resolved with explicit rejection of ambiguous/nonexistent times, then stored as
UTC epoch milliseconds. Display zones never determine the reservation identity.
The customer-facing date selector is the **studio date**; each slot also shows its
date in the customer's display zone.

SQLite serializes reservation changes. BEGIN IMMEDIATE encloses availability
validation, booking insert/update, history and notification intent. Overlap
triggers also reject a conflicting confirmed interval if application-level
validation is bypassed. A successful reschedule replaces an interval atomically;
an unsuccessful reschedule rolls back and preserves the original reservation.

The notification worker stores a snapshot for each booking version. It attempts
loopback SMTP after commit and records accepted/retry/failed status separately.
Message-ID is stable for a booking/version. The local receiver stores each unique
Message-ID once. This is a controlled receiver guarantee, not universal email
exactly-once delivery. Old notification snapshots remain historical evidence and
may describe an appointment version superseded by a later change.

Studio sessions are stored as token digests with expiry. Private management links
derive from a per-workspace HMAC key; databases and private key files must be
recovered together. No external calendar or payment account is connected.

Primary references: [Temporal polyfill](https://github.com/js-temporal/temporal-polyfill),
[Nodemailer SMTP](https://nodemailer.com/smtp),
[SMTP Server](https://nodemailer.com/extras/smtp-server),
[RFC 5545](https://www.rfc-editor.org/rfc/rfc5545),
[SQLite transactions](https://www.sqlite.org/lang_transaction.html).
