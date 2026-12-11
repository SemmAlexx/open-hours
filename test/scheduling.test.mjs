import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Worker } from "node:worker_threads";
import { SMTPServer } from "smtp-server";
import net from "node:net";
import ICAL from "ical.js";
import { Store } from "../server/store.mjs";
import { Mailer } from "../server/mailer.mjs";
import {
  resolveWall,
  slotsFor,
  daysFor,
  policy,
  calendar,
  customer,
  instant,
} from "../server/schedule.mjs";
const now = Date.parse("2027-03-01T12:00:00Z"),
  start = "2027-03-01T14:00:00Z";
const person = {
  service: "intro",
  start,
  name: "Casey Example",
  email: "casey@example.invalid",
  notes: "Synthetic local appointment",
  zone: "Europe/Kyiv",
};
function fixture(fn) {
  const dir = mkdtempSync(join(tmpdir(), "slotharbor-test-")),
    s = new Store(dir, () => now);
  try {
    return fn(s, dir);
  } finally {
    s.close();
    rmSync(dir, { recursive: true, force: true });
  }
}
test("wall time resolves with explicit IANA offset across daylight saving", () => {
  assert.equal(
    resolveWall("2027-03-05", "09:00", "America/New_York").toString(),
    "2027-03-05T14:00:00Z",
  );
  assert.equal(
    resolveWall("2027-03-15", "09:00", "America/New_York").toString(),
    "2027-03-15T13:00:00Z",
  );
});
test("nonexistent and repeated wall times are explicitly refused", () => {
  assert.throws(() => resolveWall("2027-03-14", "02:30", "America/New_York"));
  assert.throws(() => resolveWall("2027-11-07", "01:30", "America/New_York"));
});
test("availability never invents missing DST times", () => {
  const rules = {
    ...policy,
    weekdays: [7],
    windows: [["01:00", "04:00"]],
    leadMinutes: 0,
  };
  const slots = slotsFor(
    "2027-03-14",
    "intro",
    Date.parse("2027-03-14T04:00:00Z"),
    [],
    rules,
  );
  assert(slots.length > 0);
  for (const s of slots)
    assert.equal(
      instant(s.start).toZonedDateTimeISO(rules.zone).hour === 2,
      false,
    );
});
test("weekends, past dates, lead time and booking horizon are enforced", () => {
  assert.deepEqual(slotsFor("2027-03-06", "intro", now), []);
  assert.deepEqual(slotsFor("2027-02-28", "intro", now), []);
  assert.deepEqual(slotsFor("2027-04-10", "intro", now), []);
  for (const d of daysFor("intro", now))
    for (const s of d.slots)
      assert(instant(s.start).epochMilliseconds >= now + 120 * 60000);
});
test("duration plus buffer stays within work windows and avoids lunch", () => {
  for (const id of ["intro", "review", "workshop"])
    for (const s of slotsFor("2027-03-01", id, now)) {
      const end = instant(s.end).toZonedDateTimeISO(policy.zone);
      assert(end.hour < 12 || end.hour >= 13);
      assert(end.hour < 17);
      assert.equal(
        instant(s.start).toZonedDateTimeISO(policy.zone).minute % 15,
        0,
      );
    }
});
test("an offset-free timestamp and invalid contact/header fields are refused", () => {
  assert.throws(() => instant("2027-03-01T09:00:00"));
  for (const change of [
    { name: "a\r\nbcc: injected" },
    { email: "x@example.invalid\r\nInjected: yes" },
    { zone: "invalid-zone" },
  ])
    assert.throws(() => customer({ ...person, ...change }));
});
test("confirmation and outbox intent are committed together", () =>
  fixture((s) => {
    const b = s.book(person, "booking-atomic-key-001");
    assert.equal(b.booking.status, "confirmed");
    assert.equal(s.mail().length, 1);
    assert.equal(s.history(b.booking.id).length, 1);
  }));
test("successful request replay has one booking and one notification", () =>
  fixture((s) => {
    const a = s.book(person, "same-request-key-001"),
      b = s.book(person, "same-request-key-001");
    assert.equal(a.booking.id, b.booking.id);
    assert.equal(b.replayed, true);
    assert.equal(s.all().length, 1);
    assert.equal(s.mail().length, 1);
    assert.throws(() =>
      s.book({ ...person, name: "Other person" }, "same-request-key-001"),
    );
  }));
test("overlapping intervals and studio buffer refuse another appointment", () =>
  fixture((s) => {
    s.book(person, "buffer-booking-one");
    for (const other of [
      "2027-03-01T14:00:00Z",
      "2027-03-01T14:15:00Z",
      "2027-03-01T14:30:00Z",
    ])
      assert.throws(() =>
        s.book({ ...person, start: other }, "buffer-" + other),
      );
    assert.equal(
      s.book(
        { ...person, start: "2027-03-01T14:45:00Z" },
        "buffer-booking-next",
      ).booking.status,
      "confirmed",
    );
  }));
test("database overlap trigger also rejects writes that bypass availability code", () =>
  fixture((s) => {
    s.book(person, "trigger-booking-one");
    assert.throws(
      () =>
        s.db
          .prepare(
            "INSERT INTO bookings SELECT 'new-id','new-request','hash',service,start,end,occupiedEnd,status,version,name,email,notes,zone,created,updated FROM bookings LIMIT 1",
          )
          .run(),
      /slot_conflict/,
    );
    assert.equal(s.all().length, 1);
  }));
test("private capability refuses another booking identifier or altered token", () =>
  fixture((s) => {
    const b = s.book(person, "private-link-booking");
    assert.throws(() => s.access(b.booking.id, b.token + "x"));
    assert.throws(() => s.access("another-id", b.token));
    assert.equal(s.access(b.booking.id, b.token).name, person.name);
  }));
test("reschedule is versioned and releases the prior interval only on success", () =>
  fixture((s) => {
    const b = s.book(person, "reschedule-first-key");
    const c = s.book(
      { ...person, start: "2027-03-01T15:00:00Z" },
      "reschedule-other-key",
    );
    assert.throws(() =>
      s.change(b.booking.id, b.token, {
        kind: "reschedule",
        version: 1,
        start: new Date(c.booking.start).toISOString(),
      }),
    );
    assert.equal(s.get(b.booking.id).start, Date.parse(start));
    const next = s.change(b.booking.id, b.token, {
      kind: "reschedule",
      version: 1,
      start: "2027-03-01T16:00:00Z",
    });
    assert.equal(next.version, 2);
    assert.equal(
      s.book(person, "released-time-new-key").booking.status,
      "confirmed",
    );
  }));
test("stale change and repeated cancellation cannot duplicate events", () =>
  fixture((s) => {
    const b = s.book(person, "cancel-first-request");
    const c = s.change(b.booking.id, b.token, { kind: "cancel", version: 1 });
    assert.equal(c.status, "cancelled");
    assert.throws(() =>
      s.change(b.booking.id, b.token, { kind: "cancel", version: 1 }),
    );
    assert.equal(s.history(b.booking.id).length, 2);
    assert.equal(s.mail().length, 2);
  }));
test("staff sessions are random, expiry-bound and revoked on sign-out", () => {
  const dir = mkdtempSync(join(tmpdir(), "slotharbor-auth-"));
  let clock = now;
  const s = new Store(dir, () => clock);
  try {
    assert.throws(() => s.login("incorrect"));
    const token = s.login(readFileSync(join(dir, "staff-access.txt"), "utf8"));
    assert(s.session(token));
    clock += 2 * 3600000 + 1;
    assert(!s.session(token));
    clock = now;
    const other = s.login(readFileSync(join(dir, "staff-access.txt"), "utf8"));
    s.logout(other);
    assert(!s.session(other));
    assert.equal(statSync(join(dir, "staff-access.txt")).mode & 0o777, 0o600);
  } finally {
    s.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
test("calendar snapshots parse with UTC instants, stable UID and version sequence", () =>
  fixture((s) => {
    const b = s.book(
      { ...person, notes: "A, B; newline\nUnicode: розмова ".repeat(6) },
      "ical-booking-first",
    );
    const before = calendar(b.booking, now);
    const first = new ICAL.Component(ICAL.parse(before)).getFirstSubcomponent(
      "vevent",
    );
    assert.equal(
      first.getFirstPropertyValue("uid"),
      b.booking.id + "@slotharbor.invalid",
    );
    assert.equal(
      first.getFirstPropertyValue("dtstart").toJSDate().getTime(),
      b.booking.start,
    );
    for (const line of before.split("\r\n"))
      assert(Buffer.byteLength(line) <= 75);
    const cancelled = s.change(b.booking.id, b.token, {
      kind: "cancel",
      version: 1,
    });
    const event = new ICAL.Component(
      ICAL.parse(calendar(cancelled, now)),
    ).getFirstSubcomponent("vevent");
    assert.equal(event.getFirstPropertyValue("status"), "CANCELLED");
    assert.equal(event.getFirstPropertyValue("sequence"), 1);
  }));
test("bookings and capability remain usable after SQLite restart", () => {
  const dir = mkdtempSync(join(tmpdir(), "slotharbor-restart-"));
  let s = new Store(dir, () => now);
  const b = s.book(person, "persistent-booking-key");
  s.close();
  s = new Store(dir, () => now);
  try {
    assert.equal(s.access(b.booking.id, b.token).status, "confirmed");
    assert.equal(s.mail().length, 1);
    assert.equal(statSync(join(dir, "workspace.sqlite")).mode & 0o777, 0o600);
  } finally {
    s.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
test("two independent worker connections racing for one slot admit exactly one", async () => {
  const dir = mkdtempSync(join(tmpdir(), "slotharbor-race-"));
  const original = new Store(dir, () => now);
  original.close();
  const barrier = new SharedArrayBuffer(4);
  let ready = 0;
  const workers = [];
  try {
    const results = await Promise.all(
      [0, 1].map(
        (i) =>
          new Promise((ok, no) => {
            const w = new Worker(
              new URL("./race-worker.mjs", import.meta.url),
              {
                workerData: {
                  directory: dir,
                  now,
                  start,
                  key: "race-booking-key-" + i,
                  barrier,
                },
              },
            );
            workers.push(w);
            w.on("error", no);
            w.on("message", (m) => {
              if (m.ready) {
                if (++ready === 2) {
                  Atomics.store(new Int32Array(barrier), 0, 1);
                  Atomics.notify(new Int32Array(barrier), 0, 2);
                }
              } else ok(m);
            });
          }),
      ),
    );
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
  } finally {
    await Promise.all(workers.map((w) => w.terminate()));
    rmSync(dir, { recursive: true, force: true });
  }
});
test("real SMTP failure retains intent; recovery sends one MIME message with calendar", async () => {
  const dir = mkdtempSync(join(tmpdir(), "slotharbor-smtp-"));
  let clock = now;
  const s = new Store(dir, () => clock);
  const probe = net.createServer();
  await new Promise((r) => probe.listen(0, "127.0.0.1", r));
  const port = probe.address().port;
  await new Promise((r) => probe.close(r));
  const mailer = new Mailer(s, port);
  const received = [];
  const smtp = new SMTPServer({
    authOptional: true,
    disabledCommands: ["AUTH", "STARTTLS"],
    logger: false,
    onData(stream, session, done) {
      let text = "";
      stream.on("data", (c) => (text += c));
      stream.on("end", () => {
        received.push(text);
        done();
      });
    },
  });
  try {
    s.book(person, "smtp-booking-retry-001");
    await mailer.tick();
    assert.equal(s.mail()[0].status, "retry");
    assert.equal(s.mail()[0].attempts, 1);
    await new Promise((r) => smtp.listen(port, "127.0.0.1", r));
    clock += 5000;
    await mailer.tick();
    assert.equal(s.mail()[0].status, "accepted");
    assert.equal(received.length, 1);
    assert(received[0].includes("text/calendar"));
    assert(received[0].includes("Message-ID:"));
    await mailer.tick();
    assert.equal(received.length, 1);
  } finally {
    mailer.close();
    await new Promise((r) => smtp.close(r));
    s.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
