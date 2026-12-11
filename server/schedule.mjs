import { Temporal } from "@js-temporal/polyfill";
export class Refusal extends Error {
  constructor(message, status = 422) {
    super(message);
    this.status = status;
  }
}
export const services = [
  {
    id: "intro",
    name: "Introduction call",
    duration: 30,
    description: "A little context, a few questions, and a clear next step.",
    tag: "A good place to start",
  },
  {
    id: "review",
    name: "Project review",
    duration: 45,
    description:
      "Bring a brief or an existing product. We will work through the details.",
    tag: "Make the next move clear",
  },
  {
    id: "workshop",
    name: "Working session",
    duration: 60,
    description: "Time to look closely at a challenge and explore the options.",
    tag: "Room to think together",
  },
];
export const policy = {
  zone: "America/New_York",
  weekdays: [1, 2, 3, 4, 5],
  windows: [
    ["09:00", "12:00"],
    ["13:00", "17:00"],
  ],
  buffer: 15,
  step: 15,
  leadMinutes: 120,
  horizonDays: 28,
};
export const service = (id) => {
  const s = services.find((s) => s.id === id);
  if (!s) throw new Refusal("Choose an available session.");
  return s;
};
export const instant = (text) => {
  try {
    if (typeof text !== "string" || text.length > 40) throw Error();
    return Temporal.Instant.from(text);
  } catch {
    throw new Refusal("Use an exact timestamp with a UTC offset.");
  }
};
export function zone(name) {
  try {
    if (
      typeof name !== "string" ||
      !name ||
      name.length > 80 ||
      /^[+-]/.test(name)
    )
      throw Error();
    Temporal.Now.zonedDateTimeISO(name);
    return name;
  } catch {
    throw new Refusal("Choose a recognized IANA time zone.");
  }
}
// Reject nonexistent and repeated wall times explicitly instead of silently
// moving a customer's appointment across a daylight-saving transition.
export function resolveWall(date, time, timeZone) {
  try {
    zone(timeZone);
    const d = Temporal.PlainDate.from(date),
      t = Temporal.PlainTime.from(time);
    return Temporal.ZonedDateTime.from(
      {
        timeZone,
        year: d.year,
        month: d.month,
        day: d.day,
        hour: t.hour,
        minute: t.minute,
      },
      { disambiguation: "reject" },
    ).toInstant();
  } catch {
    throw new Refusal(
      "This wall time is ambiguous or unavailable in the selected zone.",
    );
  }
}
export function slotsFor(
  date,
  serviceId,
  nowMs,
  bookings = [],
  rules = policy,
) {
  const s = service(serviceId);
  let d;
  try {
    d = Temporal.PlainDate.from(date);
  } catch {
    throw new Refusal("Use a valid studio calendar date.");
  }
  const today = Temporal.Instant.fromEpochMilliseconds(nowMs)
    .toZonedDateTimeISO(rules.zone)
    .toPlainDate();
  if (
    Temporal.PlainDate.compare(d, today) < 0 ||
    Temporal.PlainDate.compare(d, today.add({ days: rules.horizonDays })) > 0 ||
    !rules.weekdays.includes(d.dayOfWeek)
  )
    return [];
  const result = [];
  for (const [from, to] of rules.windows) {
    let wall = d.toPlainDateTime(from);
    const end = d.toPlainDateTime(to);
    while (Temporal.PlainDateTime.compare(wall, end) < 0) {
      let start;
      try {
        start = resolveWall(
          d.toString(),
          wall.toPlainTime().toString(),
          rules.zone,
        ).epochMilliseconds;
      } catch {
        wall = wall.add({ minutes: rules.step });
        continue;
      }
      const finish = start + s.duration * 60000,
        occupiedEnd = finish + rules.buffer * 60000;
      let windowEnd;
      try {
        windowEnd = resolveWall(d.toString(), to, rules.zone).epochMilliseconds;
      } catch {
        throw new Refusal("The working window ends at an ambiguous wall time.");
      }
      if (
        occupiedEnd <= windowEnd &&
        start >= nowMs + rules.leadMinutes * 60000 &&
        !bookings.some(
          (b) =>
            b.status === "confirmed" &&
            b.start < occupiedEnd &&
            b.occupiedEnd > start,
        )
      )
        result.push({
          start: Temporal.Instant.fromEpochMilliseconds(start).toString(),
          end: Temporal.Instant.fromEpochMilliseconds(finish).toString(),
          studioDate: d.toString(),
        });
      wall = wall.add({ minutes: rules.step });
    }
  }
  return result;
}
export function daysFor(serviceId, nowMs, bookings = []) {
  const today = Temporal.Instant.fromEpochMilliseconds(nowMs)
    .toZonedDateTimeISO(policy.zone)
    .toPlainDate();
  return Array.from({ length: policy.horizonDays + 1 }, (_, i) =>
    today.add({ days: i }).toString(),
  ).map((date) => ({
    date,
    slots: slotsFor(date, serviceId, nowMs, bookings),
  }));
}
export function customer(input) {
  if (
    !input ||
    typeof input.name !== "string" ||
    typeof input.email !== "string" ||
    typeof input.notes !== "string"
  )
    throw new Refusal("Add a name, email and optional context.");
  const name = input.name.trim(),
    email = input.email.trim().toLowerCase(),
    notes = input.notes.trim();
  if (
    name.length < 2 ||
    name.length > 80 ||
    /[\r\n\x00-\x1f]/.test(name) ||
    email.length > 200 ||
    !/^[-a-z0-9.!#$%&'*+/=?^_`{|}~]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(email) ||
    notes.length > 1000 ||
    /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(notes)
  )
    throw new Refusal("Check the contact fields and context length.");
  zone(input.zone);
  return { name, email, notes, zone: input.zone };
}
const escape = (s) =>
  String(s)
    .replaceAll("\\", "\\\\")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replaceAll(";", "\\;")
    .replaceAll(",", "\\,");
function fold(s) {
  const rows = [];
  let row = "";
  for (const ch of s) {
    if (Buffer.byteLength(row + ch) > 75) {
      rows.push(row);
      row = " " + ch;
    } else row += ch;
  }
  rows.push(row);
  return rows.join("\r\n");
}
const stamp = (ms) =>
  new Date(ms)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}Z$/, "Z");
export function calendar(b, updated = Date.now()) {
  const s = service(b.service);
  const rows = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Open Hours//Local appointment reference//EN",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    "UID:" + b.id + "@slotharbor.invalid",
    "DTSTAMP:" + stamp(updated),
    "DTSTART:" + stamp(b.start),
    "DTEND:" + stamp(b.end),
    "SEQUENCE:" + (b.version - 1),
    "STATUS:" + (b.status === "cancelled" ? "CANCELLED" : "CONFIRMED"),
    "SUMMARY:" + escape(s.name + " · Reference studio"),
    "DESCRIPTION:" +
      escape(
        "Synthetic local appointment. Calendar file is a snapshot, not a synced invitation.\n" +
          b.notes,
      ),
    "LOCATION:Local reference workspace",
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return rows.map(fold).join("\r\n") + "\r\n";
}
