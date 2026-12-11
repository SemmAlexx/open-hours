import nodemailer from "nodemailer";
import { calendar, service } from "./schedule.mjs";
export class Mailer {
  constructor(store, port = 1026) {
    this.store = store;
    this.busy = false;
    this.transport = nodemailer.createTransport({
      host: "127.0.0.1",
      port,
      secure: false,
      ignoreTLS: true,
      connectionTimeout: 1500,
      greetingTimeout: 1500,
      socketTimeout: 2500,
    });
  }
  async tick() {
    if (this.busy) return;
    const s = this.store,
      job = s.db
        .prepare(
          "SELECT * FROM outbox WHERE status IN ('queued','retry') AND nextTry<=? ORDER BY created,id LIMIT 1",
        )
        .get(s.clock());
    if (!job) return;
    this.busy = true;
    try {
      s.db
        .prepare(
          "UPDATE outbox SET status='sending',attempts=attempts+1 WHERE id=?",
        )
        .run(job.id);
      const b = JSON.parse(job.snapshot),
        name = service(b.service).name;
      const link =
        "http://127.0.0.1:8801/#manage=" + b.id + "." + s.token(b.id);
      const result = await this.transport.sendMail({
        from: "Reference Studio <studio@slotharbor.invalid>",
        to: b.email,
        messageId: "<" + job.id + "@slotharbor.invalid>",
        subject: "Open Hours · " + job.kind + " · " + name,
        text: [
          "Local demonstration email. Captured only by the bundled SMTP inbox.",
          name + " — " + job.kind,
          "Starts: " + new Date(b.start).toISOString(),
          "Duration: " + service(b.service).duration + " minutes",
          "Private management link (do not share): " + link,
          "Calendar attachment is a snapshot; no external calendar is synced.",
        ].join("\n"),
        attachments: [
          {
            filename: "appointment.ics",
            content: calendar(b, b.updated),
            contentType: "text/calendar; charset=utf-8",
          },
        ],
      });
      if (!result.accepted.length)
        throw Error("No recipient accepted by the local inbox.");
      s.db
        .prepare("UPDATE outbox SET status='accepted',response=? WHERE id=?")
        .run(String(result.response).slice(0, 200), job.id);
    } catch (e) {
      const attempts = job.attempts + 1;
      s.db
        .prepare("UPDATE outbox SET status=?,nextTry=?,response=? WHERE id=?")
        .run(
          attempts >= 3 ? "failed" : "retry",
          s.clock() + Math.min(30000, 1000 * 2 ** attempts),
          String(e.code ?? e.message).slice(0, 180),
          job.id,
        );
    } finally {
      this.busy = false;
    }
  }
  close() {
    this.transport.close();
  }
}
