# Open Hours 1.0 — user guide

A local appointment booking studio with server-generated slots, atomic reservations, private management links and real captured SMTP messages.

## Install and start

Requirements: Node.js 26.7+ and npm 11+. Use the source ZIP from the release, or clone the repository. Open a terminal in that project directory.

```sh
node scripts/product.mjs check
node scripts/product.mjs install
node scripts/product.mjs start
```

Open **http://127.0.0.1:8801**. The installer restores the committed dependency locks and builds the original frontend/backend; it does not replace the backend with a browser simulation. First installation needs internet access. No paid provider account or runtime API key is required for the included synthetic examples. The launcher does not install or modify system-wide PostgreSQL/.NET services. Existing occupied ports are refused by the owned stack.

The original detailed setup route remains in the root README. Supported/verified operating-system conditions are described in [ACCEPTANCE.md](ACCEPTANCE.md).

## Access

The generated studio access code is in .artifacts/runtime/staff-access.txt. Guest management links are bearer capabilities; keep them private.

## Complete the workflow

1. Choose a session, IANA display zone and an available server-generated time.
2. Reserve using synthetic contact details and inspect the actual local email receipt.
3. Download the calendar snapshot or reschedule through the private management link.
4. Confirm cancellation and inspect the studio ledger and captured message history.

## Stop, keep and recover work

Use Ctrl-C in the terminal that owns the app. After stopping the stack, keep .artifacts/runtime together with its generated keys and local SQLite data. Booking management links and captured messages are private.

Retain private state outside Git and public releases. Do not delete or replace it to fix a startup error. Read the visible error, confirm required versions and free ports, then retry. The launcher never automatically resets a working database. After a crash, follow the existing recovery semantics in the root README and architecture record.

## Release boundary

Synthetic studio; SMTP stays in a local capture process. No real appointment, external mail, payments, video meetings or calendar-provider sync. Calendar files are snapshots.

This is an original self-initiated product developed with AI assistance. Public examples are synthetic. No customer deployment, paid contract, customer usage or commercial outcome is claimed.

## Evidence and handover

[18 native/domain checks and 17 browser/HTTP scenarios](ACCEPTANCE.md) are described with their actual conditions and limits. The public release walkthrough presents actual captures and a real local recording. It is separate from the locally installed application.

Read [release scope](RELEASE_SCOPE.md), [architecture](ARCHITECTURE.md), the root README and SECURITY.md before adapting the product to other environments. Application code and original synthetic examples use MIT; third-party packages keep their upstream licenses and notices.

## Current 1.2 release

**Open Hours 1.2.0** uses a distinct working interface: Studio calendar: session summary, real date availability, explicit time zone and booking lifecycle. Current captures come from the actual local application. [Paired design QA](../design-qa.md) and [implementation CI](https://github.com/SemmAlexx/open-hours/actions/runs/48831608753) record the observations; the original verification below remains historical evidence. The retained 1.0 video shows the earlier name/interface.

18 domain/contract checks and 18 browser scenarios passed on the implementation commit. Synthetic studio; SMTP stays in a local capture process. No real appointment, external mail, payments, video meetings or calendar-provider sync. Calendar files are snapshots.
