# Security boundary

This is a local synthetic studio reference, not a publicly deployed scheduling
service. Report reproducible issues through GitHub without sharing credentials,
real guest data, management links or raw emails.

## Local surfaces and identity

The launcher checks and owns only its three loopback listeners. Studio access uses
a random per-workspace code stored in a private local file, checked with scrypt.
Session tokens are random, stored as digests in SQLite, expire after two hours and
are revoked on logout. The cookie is HttpOnly and SameSite=Strict. The local HTTP
demonstration does not set Secure; public HTTPS, identity recovery, MFA and a
production identity provider are outside this implementation.

The app checks exact Host, CSRF and Origin / Sec-Fetch-Site on writes. These do not
protect against a compromised machine, filesystem owner or same-origin script.
The local inbox's HTTP API additionally requires its private generated key. SMTP
itself is an unauthenticated loopback capture listener, with no forwarding logic.
It must not be exposed to other devices. Captured raw MIME includes private
management links; only authenticated studio access should inspect it.

## Booking authority

Management links are HMAC-derived bearer capabilities, with a random private
workspace key and per-booking UUID. Anyone with a valid link can read, reschedule
or cancel that appointment. Keep it private. The browser fragment avoids ordinary
server URL logging, but a local process, browser extension or screenshot of an
address bar may still disclose it. Production link expiry, revocation and account
recovery are not implemented. Calendar files do not embed management links.

Booking writes revalidate schedule rules inside BEGIN IMMEDIATE. Separate INSERT
and UPDATE triggers prevent overlapping confirmed occupancy intervals, including
the studio buffer. Requests carry an idempotency key; the same key with changed
details is refused. Changes require the current version and preserve the old time
on failure. Cancellation is allowed only before the appointment starts. No holds,
deposits, payments, external availability source or multi-host coordination exists.

## Delivery and persistence

Reservation, change history and outbox intent commit together. Mail is attempted
afterward, with up to three attempts and bounded backoff. SMTP acceptance is not
proof of a real user's inbox delivery or calendar import. The local sink deduplicates
Message-ID; other SMTP receivers are not guaranteed to do so. A crash after remote
acceptance may cause a resend. Failed messages remain visible; they are not
silently treated as delivered.

Workspace directories use 0700; keys, codes and SQLite files use 0600 under a
restrictive umask. Storage is not encrypted or tamper-proof. Back up databases
and keys together for local recovery. There is no retention/deletion workflow,
production abuse protection, independent penetration test or availability SLA.
Bundled screenshots, recordings and public evidence use synthetic guests and
exclude credential values and raw capability-bearing messages.
