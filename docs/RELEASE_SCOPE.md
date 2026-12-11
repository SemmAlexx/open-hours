# Open Hours 1.0 — released scope

## Delivered product

A local appointment booking studio with server-generated slots, atomic reservations, private management links and real captured SMTP messages.

This release completes the documented local workflow below. Version 1.0 identifies this declared scope, not unlimited features or production certification.

- Choose a session, IANA display zone and an available server-generated time.
- Reserve using synthetic contact details and inspect the actual local email receipt.
- Download the calendar snapshot or reschedule through the private management link.
- Confirm cancellation and inspect the studio ledger and captured message history.

## Installation and delivery

- Original application and backend, committed dependency locks, readable source and MIT application license.
- Prerequisite check, explicit installation/production build and local launch through `node scripts/product.mjs`.
- [User guide](USER_GUIDE.md), persistence/recovery notes, security boundary and architecture.
- Public release walkthrough using actual screenshots and a real local recording. No hosted backend is implied by that page.
- Source release archive with generated credentials, private workspaces, models, SDKs, node_modules, database files and build caches excluded.

## Acceptance and limits

The verification record documents 18 native/domain checks and 17 browser/HTTP scenarios. Read [the actual record](ACCEPTANCE.md) for native/CI differences, bounded fixtures and retained limitations. Automated checks are not an independent audit or a guarantee for all possible inputs.

Synthetic studio; SMTP stays in a local capture process. No real appointment, external mail, payments, video meetings or calendar-provider sync. Calendar files are snapshots.

Original self-initiated portfolio work developed with AI assistance. All public example data is synthetic; customer contracts, revenue and external deployment are not fabricated.

## Current 1.2 release

**Open Hours 1.2.0** uses a distinct working interface: Studio calendar: session summary, real date availability, explicit time zone and booking lifecycle. Current captures come from the actual local application. [Paired design QA](../design-qa.md) and [implementation CI](https://github.com/SemmAlexx/open-hours/actions/runs/48831608753) record the observations; the original verification below remains historical evidence. The retained 1.0 video shows the earlier name/interface.

18 domain/contract checks and 18 browser scenarios passed on the implementation commit. Synthetic studio; SMTP stays in a local capture process. No real appointment, external mail, payments, video meetings or calendar-provider sync. Calendar files are snapshots.
