# Handover

This is a newly authored reference studio. No client work, testimonial, live
business identity or paid deployment is implied.

## Start and inspect

1. Install pinned dependencies, build and start using the README commands.
2. Open the booking page at 127.0.0.1:8801. Use a synthetic contact address.
3. Confirm a session and keep its private management page. Download the calendar
   snapshot, reschedule and cancel to observe the versioned outcome.
4. Open the studio desk with the generated code from the private workspace file.
   Check both the appointment ledger and actual local SMTP capture.
5. Stop with Ctrl-C. Restart retains reservations, history, sessions and messages.

## Reviewable delivery

The repository includes a real browser walkthrough, screenshots, runnable checks,
published acceptance criteria and the known reference boundary. The notification
receipt states SMTP acceptance rather than claiming external inbox delivery.
The video shows actual interaction with synthetic data and an explicit fixed test
clock. Source, private-data exclusions and license notices are reviewable.

The calendar download is a UTC snapshot. Reimport behavior varies between clients;
no specific Google/Outlook import, synchronization or invite-update behavior was
tested. A new version retains UID and increments sequence, with CANCELLED status
after cancellation.

## Changes a real client would scope separately

- Hosting, HTTPS, secret management, identity recovery, authorization review and
  rate/abuse controls for an internet-facing service.
- Their actual calendar/provider availability, email service, domain verification
  and meeting-room integration, validated in their own authorized test accounts.
- Payment/deposit requirements, multiple staff/resources, temporary holds,
  scheduling policy, consent/retention requirements and operational monitoring.

For a first bounded engagement, agree on one measurable result, a supplied example
or reproducible issue, acceptance criteria and the exact handover before expanding
the scope. This reference can demonstrate implementation and reviewability; it
does not establish a first-client win rate or guarantee an Upwork contract.
