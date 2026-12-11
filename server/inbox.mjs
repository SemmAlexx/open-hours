import { SMTPServer } from "smtp-server";
import { DatabaseSync } from "node:sqlite";
import { createServer } from "node:http";
import {
  mkdirSync,
  existsSync,
  readFileSync,
  writeFileSync,
  chmodSync,
} from "node:fs";
import { resolve, join } from "node:path";
import { randomBytes, timingSafeEqual } from "node:crypto";
process.umask(0o077);
const directory = resolve(
  process.env.SLOTHARBOR_WORKSPACE ?? ".artifacts/runtime",
);
mkdirSync(directory, { recursive: true, mode: 0o700 });
const keyPath = join(directory, "inbox.key");
if (!existsSync(keyPath))
  writeFileSync(keyPath, randomBytes(32).toString("hex"), {
    mode: 0o600,
    flag: "wx",
  });
const key = readFileSync(keyPath, "utf8");
const db = new DatabaseSync(join(directory, "inbox.sqlite"));
chmodSync(join(directory, "inbox.sqlite"), 0o600);
db.exec(
  "PRAGMA busy_timeout=5000; CREATE TABLE IF NOT EXISTS messages(id INTEGER PRIMARY KEY,messageId TEXT UNIQUE NOT NULL,subject TEXT NOT NULL,recipients TEXT NOT NULL,raw TEXT NOT NULL,created INTEGER NOT NULL);",
);
function decodeSubject(s) {
  return s.replace(/=\?utf-8\?([bq])\?([^?]+)\?=/gi, (_, kind, text) =>
    kind.toLowerCase() === "b"
      ? Buffer.from(text, "base64").toString("utf8")
      : Buffer.from(
          text
            .replaceAll("_", " ")
            .replace(/=([0-9a-f]{2})/gi, (_, h) =>
              String.fromCharCode(parseInt(h, 16)),
            ),
          "binary",
        ).toString("utf8"),
  );
}
export function createInbox(onMessage) {
  return new SMTPServer({
    name: "slotharbor.local",
    authOptional: true,
    disableReverseLookup: true,
    disabledCommands: ["AUTH", "STARTTLS"],
    size: 262144,
    logger: false,
    onData(stream, session, callback) {
      const chunks = [];
      let n = 0;
      stream.on("data", (c) => {
        n += c.length;
        if (n <= 262144) chunks.push(c);
      });
      stream.on("end", () => {
        try {
          if (n > 262144) throw Error("Message too large.");
          const raw = Buffer.concat(chunks).toString("utf8");
          const headers = raw
            .split(/\r?\n\r?\n/)[0]
            .replace(/\r?\n[ \t]+/g, "");
          const id = headers.match(/^message-id:\s*(.+)$/im)?.[1];
          if (!id) throw Error("Message-ID required.");
          onMessage({
            messageId: id,
            subject: decodeSubject(
              headers.match(/^subject:\s*(.+)$/im)?.[1] ?? "",
            ),
            recipients: session.envelope.rcptTo.map((r) => r.address),
            raw,
            created: Date.now(),
          });
          callback(null, "Captured by the local test inbox");
        } catch (e) {
          callback(e);
        }
      });
    },
  });
}
const smtp = createInbox((m) => {
  db.prepare(
    "INSERT OR IGNORE INTO messages(messageId,subject,recipients,raw,created) VALUES(?,?,?,?,?)",
  ).run(m.messageId, m.subject, JSON.stringify(m.recipients), m.raw, m.created);
});
await new Promise((ok, no) => {
  smtp.once("error", no);
  smtp.listen(1026, "127.0.0.1", ok);
});
const http = createServer((req, res) => {
  const supplied = Buffer.from(req.headers["x-inbox-key"] ?? ""),
    expected = Buffer.from(key);
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/json");
  if (
    req.headers.host !== "127.0.0.1:8802" ||
    supplied.length !== expected.length ||
    !timingSafeEqual(supplied, expected)
  ) {
    res.writeHead(403);
    res.end("{}");
    return;
  }
  if (req.method !== "GET" || req.url !== "/messages") {
    res.writeHead(404);
    res.end("{}");
    return;
  }
  res.end(
    JSON.stringify(
      db
        .prepare("SELECT * FROM messages ORDER BY id DESC LIMIT 50")
        .all()
        .map((m) => ({ ...m, recipients: JSON.parse(m.recipients) })),
    ),
  );
});
http.listen(8802, "127.0.0.1", () =>
  console.log("Local SMTP inbox ready; no external delivery."),
);
const stop = () =>
  http.close(() =>
    smtp.close(() => {
      db.close();
      process.exit(0);
    }),
  );
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
