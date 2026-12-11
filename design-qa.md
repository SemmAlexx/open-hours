# SlotHarbor · Studio Calendar QA

final result: passed

## Target and normalized paired evidence

The user delegated all remaining designs on 11 December 2026. The chosen target is the [studio calendar concept](docs/design/selected-concept.png), an AI-generated design reference, not a product screenshot. Actual application: http://127.0.0.1:8801, original Node/SQLite/SMTP backend.

Reference: 1487 × 1058 pixels. Browser: 1487 × 1058 CSS pixels, devicePixelRatio 1. Actual full-page capture: 1487 × 1140; [paired full comparison](docs/design/comparison-final.jpg) uses its unscaled top 1487 × 1058. [Focused comparison](docs/design/comparison-focused.jpg) was opened in the same paired form. State: Introduction call, March 1, 2027, 9:00 AM New York selected, actual fixed synthetic test clock.

## Iterations and findings

- Initial comparison — blocked, P1: the selected time inherited a pale hover background with white text. Fixed the selected hover rule so it retains the terracotta fill and white text, including while the pointer rests on it.
- Initial comparison — blocked, P2: calendar weekdays and rows were compressed upward. Increased the month-heading gap and desktop row gaps; the date grid now begins at y408 versus approximately y410 in the target.
- Final comparison — passed: the real frame begins at x45/y199 and has three continuous session/calendar/time regions. Its extra 15px height comes from the accurate recheck hint and retained accessible date dropdown. No actionable P0/P1/P2 findings remain.

## Required fidelity surfaces

- Typography: Arial/Helvetica sans, 36px wordmark, 28–32px section identities, 16–18px primary choices and times. Small notes remain supplementary.
- Spacing: one wide booking frame, 25% / 42.5% / 32.5% desktop tracks, 56px day controls and 18px grid gaps. Phone layouts stack session, calendar and times. Details/confirmation are separate real states, without a marketing hero.
- Colors: warm ivory, espresso type, restrained terracotta selected dates/times and actions. Selected controls keep sufficient foreground/background contrast under hover.
- Assets: native text wordmark, actual calendar controls and MIT-licensed Phosphor icons. No generated imagery is used to imitate availability or a booking receipt. Screenshots come from the real app.
- Content: dates and slots come from backend availability. March 30/31 and month navigation are disabled when outside the actual horizon, unlike the illustrative concept. The original Studio date select remains as an accessible alternative. Foreign zones show local dates beneath times and label the studio date explicitly, preserving real UTC instants.

## Native behavior and responsive checks

Verified selecting a different available date clears the previous time; weekends/unavailable dates cannot be selected. New York 9:00 AM remains the same instant when shown as 4:00 PM in Kyiv. Tokyo slots show March 2 after local midnight rather than losing that date context.

A synthetic guest completed actual booking, local SMTP acceptance, rescheduling to March 2 and cancellation. The record advanced through versions 1, 2 and 3, retaining cancelled history. The signed-in studio ledger showed the cancelled appointment and three actual captured SMTP message entries. Raw messages/private management capabilities were not included in public screenshots.

Calendar, details form, guide and authenticated studio views had no page overflow at 320, 390, 768 and 1440 CSS pixels. A current 390px calendar was captured. Browser warning/error logs were empty. All 18 native domain/persistence/SMTP checks and the production build passed. The automated browser suite is retained and extended with a date-selection/availability regression.

## Checklist

- [x] Actual service, availability, IANA zone, instant and booking state.
- [x] Calendar selection and accessible date alternative stay synchronized.
- [x] Real local confirmation, reschedule, cancellation and SMTP evidence.
- [x] Current captures, paired full/focused comparisons and narrow layouts.
- [x] No private access code, bearer management link or raw MIME token is published in captures.

P3: long slot lists scroll inside the time column. This preserves every actual available start time instead of clipping the schedule to the illustrative subset.

## 1.2 name and current captures

The user delegated a new product name: Open Hours. The original selected reference retains its historical wordmark. Current 1.2 full and focused paired comparisons were reviewed with the real application; the working composition is retained. New screenshots were recaptured after the real build and backend restart. Canonical repository links use the new name; compatibility identifiers and private state remain stable. The current 390-pixel view passed without document overflow. No new P0/P1/P2 visual issue was introduced by the name change.

Repeated the real booking, rescheduling and cancellation flow with synthetic Jamie Example. All three new notifications were accepted by the separate SMTP inbox with Open Hours subjects. The studio capture retains those three current messages and three older SlotHarbor messages as immutable historical evidence; their subjects are not rewritten. No raw MIME or capability link is published. All 18 domain checks passed again.
