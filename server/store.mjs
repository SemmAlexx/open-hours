import { DatabaseSync } from "node:sqlite";
import {
  mkdirSync,
  chmodSync,
  existsSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { resolve, join } from "node:path";
import {
  randomBytes,
  randomUUID,
  createHash,
  createHmac,
  timingSafeEqual,
  scryptSync,
} from "node:crypto";
import { Temporal } from "@js-temporal/polyfill";
import {
  Refusal,
  customer,
  service,
  instant,
  slotsFor,
  policy,
  daysFor,
} from "./schedule.mjs";
const hash = (s) => createHash("sha256").update(s).digest("hex");
export class Store {
  constructor(directory = ".artifacts/runtime", clock = Date.now) {
    this.directory = resolve(directory);
    this.clock = clock;
    mkdirSync(this.directory, { recursive: true, mode: 0o700 });
    chmodSync(this.directory, 0o700);
    const secret = (name, generate) => {
      const path = join(this.directory, name);
      if (!existsSync(path))
        writeFileSync(path, generate(), { mode: 0o600, flag: "wx" });
      return readFileSync(path);
    };
    this.key = secret("capability.key", () => randomBytes(32));
    const pass = secret("staff-access.txt", () =>
      randomBytes(18).toString("base64url"),
    );
    this.passHash = scryptSync(pass, this.key, 32);
    this.db = new DatabaseSync(join(this.directory, "workspace.sqlite"));
    chmodSync(join(this.directory, "workspace.sqlite"), 0o600);
    this.db.exec(`PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
  CREATE TABLE IF NOT EXISTS bookings(id TEXT PRIMARY KEY,request_key TEXT UNIQUE NOT NULL,request_hash TEXT NOT NULL,service TEXT NOT NULL,start INTEGER NOT NULL,end INTEGER NOT NULL,occupiedEnd INTEGER NOT NULL,status TEXT NOT NULL,version INTEGER NOT NULL,name TEXT NOT NULL,email TEXT NOT NULL,notes TEXT NOT NULL,zone TEXT NOT NULL,created INTEGER NOT NULL,updated INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,booking TEXT NOT NULL,kind TEXT NOT NULL,version INTEGER NOT NULL,detail TEXT NOT NULL,created INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS outbox(id TEXT PRIMARY KEY,booking TEXT NOT NULL,version INTEGER NOT NULL,kind TEXT NOT NULL,snapshot TEXT NOT NULL,status TEXT NOT NULL,attempts INTEGER NOT NULL,nextTry INTEGER NOT NULL,response TEXT,created INTEGER NOT NULL);
  CREATE TABLE IF NOT EXISTS sessions(digest TEXT PRIMARY KEY,expires INTEGER NOT NULL);
  CREATE TRIGGER IF NOT EXISTS no_booking_overlap_insert BEFORE INSERT ON bookings WHEN NEW.status='confirmed' BEGIN
    SELECT RAISE(ABORT,'slot_conflict') WHERE EXISTS(SELECT 1 FROM bookings WHERE status='confirmed' AND start<NEW.occupiedEnd AND occupiedEnd>NEW.start);
  END;
  CREATE TRIGGER IF NOT EXISTS no_booking_overlap_update BEFORE UPDATE ON bookings WHEN NEW.status='confirmed' BEGIN
    SELECT RAISE(ABORT,'slot_conflict') WHERE EXISTS(SELECT 1 FROM bookings WHERE id<>NEW.id AND status='confirmed' AND start<NEW.occupiedEnd AND occupiedEnd>NEW.start);
  END;`);
    this.db
      .prepare("UPDATE outbox SET status='queued' WHERE status='sending'")
      .run();
  }
  token(id) {
    return createHmac("sha256", this.key).update(id).digest("base64url");
  }
  access(id, token) {
    if (
      typeof id !== "string" ||
      typeof token !== "string" ||
      token.length > 100
    )
      throw new Refusal("This private booking link is invalid.", 404);
    const a = Buffer.from(this.token(id)),
      b = Buffer.from(token);
    if (a.length !== b.length || !timingSafeEqual(a, b))
      throw new Refusal("This private booking link is invalid.", 404);
    return this.get(id);
  }
  get(id) {
    const b = this.db.prepare("SELECT * FROM bookings WHERE id=?").get(id);
    if (!b) throw new Refusal("Booking not found.", 404);
    const { request_key, request_hash, ...safe } = b;
    return safe;
  }
  all() {
    return this.db
      .prepare("SELECT id FROM bookings ORDER BY start")
      .all()
      .map((b) => this.get(b.id));
  }
  availability(id) {
    return daysFor(id, this.clock(), this.all());
  }
  validateSlot(id, text, except) {
    const start = instant(text),
      date = start.toZonedDateTimeISO(policy.zone).toPlainDate().toString();
    const all = this.all().filter((b) => b.id !== except);
    const found = slotsFor(date, id, this.clock(), all).find(
      (s) => instant(s.start).epochMilliseconds === start.epochMilliseconds,
    );
    if (!found)
      throw new Refusal(
        "That time is no longer available. Choose another slot.",
        409,
      );
    return {
      start: start.epochMilliseconds,
      end: instant(found.end).epochMilliseconds,
      occupiedEnd: instant(found.end).epochMilliseconds + policy.buffer * 60000,
    };
  }
  event(b, kind, detail) {
    this.db
      .prepare(
        "INSERT INTO events(booking,kind,version,detail,created) VALUES(?,?,?,?,?)",
      )
      .run(b.id, kind, b.version, JSON.stringify(detail), this.clock());
    this.db
      .prepare("INSERT INTO outbox VALUES(?,?,?,?,?,?,?,?,?,?)")
      .run(
        b.id + "." + b.version,
        b.id,
        b.version,
        kind,
        JSON.stringify(b),
        "queued",
        0,
        this.clock(),
        null,
        this.clock(),
      );
  }
  transaction(fn) {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const v = fn();
      this.db.exec("COMMIT");
      return v;
    } catch (e) {
      this.db.exec("ROLLBACK");
      if (e.message.includes("slot_conflict"))
        throw new Refusal(
          "That time was just booked. Choose another slot.",
          409,
        );
      throw e;
    }
  }
  book(input, key) {
    if (typeof key !== "string" || !/^[a-zA-Z0-9-]{10,100}$/.test(key))
      throw new Refusal("Supply a unique booking request identifier.", 400);
    const person = customer(input);
    service(input.service);
    const requestHash = hash(
      JSON.stringify({
        ...person,
        service: input.service,
        start: instant(input.start).toString(),
      }),
    );
    return this.transaction(() => {
      const old = this.db
        .prepare("SELECT id,request_hash FROM bookings WHERE request_key=?")
        .get(key);
      if (old) {
        if (old.request_hash !== requestHash)
          throw new Refusal(
            "The request identifier was already used for different details.",
            409,
          );
        return {
          booking: this.get(old.id),
          token: this.token(old.id),
          replayed: true,
        };
      }
      if (this.all().length >= 500)
        throw new Refusal(
          "This reference workspace is limited to 500 bookings.",
        );
      const slot = this.validateSlot(input.service, input.start),
        id = randomUUID(),
        now = this.clock();
      const b = {
        id,
        service: input.service,
        ...slot,
        status: "confirmed",
        version: 1,
        ...person,
        created: now,
        updated: now,
      };
      this.db
        .prepare("INSERT INTO bookings VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)")
        .run(
          id,
          key,
          requestHash,
          b.service,
          b.start,
          b.end,
          b.occupiedEnd,
          b.status,
          b.version,
          b.name,
          b.email,
          b.notes,
          b.zone,
          b.created,
          b.updated,
        );
      this.event(b, "confirmed", { start: b.start, end: b.end });
      return { booking: b, token: this.token(id), replayed: false };
    });
  }
  change(id, token, input) {
    return this.transaction(() => {
      const old = this.access(id, token);
      if (!input || input.version !== old.version)
        throw new Refusal(
          "This booking changed. Reload before continuing.",
          409,
        );
      if (old.status !== "confirmed")
        throw new Refusal("This booking is already cancelled.", 409);
      if (old.start <= this.clock())
        throw new Refusal(
          "Past appointments cannot be changed in this reference.",
        );
      let b = { ...old, version: old.version + 1, updated: this.clock() };
      if (input.kind === "cancel") b.status = "cancelled";
      else if (input.kind === "reschedule") {
        const slot = this.validateSlot(old.service, input.start, id);
        if (slot.start === old.start)
          throw new Refusal("Choose a different time.");
        b = { ...b, ...slot };
      } else throw new Refusal("Choose reschedule or cancel.");
      this.db
        .prepare(
          "UPDATE bookings SET start=?,end=?,occupiedEnd=?,status=?,version=?,updated=? WHERE id=?",
        )
        .run(b.start, b.end, b.occupiedEnd, b.status, b.version, b.updated, id);
      this.event(b, input.kind === "cancel" ? "cancelled" : "rescheduled", {
        previousStart: old.start,
        start: b.start,
      });
      return b;
    });
  }
  history(id) {
    return this.db
      .prepare(
        "SELECT kind,version,detail,created FROM events WHERE booking=? ORDER BY id",
      )
      .all(id)
      .map((e) => ({ ...e, detail: JSON.parse(e.detail) }));
  }
  mail(id) {
    return this.db
      .prepare(
        "SELECT id,booking,version,kind,status,attempts,response FROM outbox" +
          (id ? " WHERE booking=?" : "") +
          " ORDER BY created,id",
      )
      .all(...(id ? [id] : []));
  }
  login(pass) {
    if (typeof pass !== "string" || pass.length > 128)
      throw new Refusal("Check the private studio access code.", 401);
    const proposed = scryptSync(pass, this.key, 32);
    if (!timingSafeEqual(proposed, this.passHash))
      throw new Refusal("Check the private studio access code.", 401);
    const token = randomBytes(32).toString("base64url");
    this.db
      .prepare("INSERT INTO sessions VALUES(?,?)")
      .run(hash(token), this.clock() + 2 * 3600000);
    return token;
  }
  session(token) {
    return (
      typeof token === "string" &&
      !!this.db
        .prepare("SELECT digest FROM sessions WHERE digest=? AND expires>?")
        .get(hash(token), this.clock())
    );
  }
  logout(token) {
    if (typeof token === "string")
      this.db.prepare("DELETE FROM sessions WHERE digest=?").run(hash(token));
  }
  close() {
    this.db.close();
  }
}
