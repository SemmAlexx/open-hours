import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { resolve, extname, join } from "node:path";
import { randomBytes } from "node:crypto";
import { Store } from "./store.mjs";
import { Mailer } from "./mailer.mjs";
import { services, policy, calendar, Refusal } from "./schedule.mjs";
process.umask(0o077);
const origin = "http://127.0.0.1:8801",
  root = resolve("frontend/dist"),
  csrf = randomBytes(32).toString("hex");
let store,
  mailer,
  ready = false,
  closing = false;
const attempts = [];
const cookie = (req) =>
  req.headers.cookie
    ?.split(";")
    .map((s) => s.trim())
    .find((s) => s.startsWith("studio="))
    ?.slice(7);
async function json(req, max = 16384) {
  if ((req.headers["content-type"] ?? "").split(";")[0] !== "application/json")
    throw new Refusal("Use JSON for this action.", 415);
  let n = 0;
  const chunks = [];
  for await (const c of req) {
    n += c.length;
    if (n > max) throw new Refusal("Request too large.", 413);
    chunks.push(c);
  }
  try {
    return JSON.parse(Buffer.concat(chunks));
  } catch {
    throw new Refusal("Malformed JSON.", 400);
  }
}
const server = createServer(async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  );
  const send = (code, data, type = "application/json") => {
    res.writeHead(code, { "Content-Type": type });
    res.end(type === "application/json" ? JSON.stringify(data) : data);
  };
  try {
    if (req.headers.host !== "127.0.0.1:8801")
      throw new Refusal("Use the configured loopback address.", 400);
    if (!ready || closing)
      throw new Refusal("The local workspace is starting or stopping.", 503);
    const url = new URL(req.url, origin),
      path = url.pathname;
    if (req.method === "GET") {
      if (path === "/api/health") {
        send(200, { ready: true });
        return;
      }
      if (path === "/api/config") {
        send(200, {
          csrf,
          services,
          policy,
          now: store.clock(),
          demoClock: !!process.env.SLOTHARBOR_DEMO_TIME,
          staff: store.session(cookie(req)),
        });
        return;
      }
      if (path === "/api/availability") {
        send(200, {
          days: store.availability(url.searchParams.get("service") ?? "intro"),
        });
        return;
      }
      if (path.startsWith("/api/staff/")) {
        if (!store.session(cookie(req)))
          throw new Refusal("Sign in to the studio desk.", 401);
        if (path === "/api/staff/bookings") {
          send(200, { bookings: store.all(), notifications: store.mail() });
          return;
        }
        if (path === "/api/staff/inbox") {
          const key = await readFile(
            join(store.directory, "inbox.key"),
            "utf8",
          );
          const r = await fetch("http://127.0.0.1:8802/messages", {
            headers: { "X-Inbox-Key": key },
          });
          if (!r.ok) throw new Refusal("Local inbox unavailable.", 503);
          send(200, await r.json());
          return;
        }
      }
      if (path.startsWith("/api/")) throw new Refusal("Not found.", 404);
      const file = resolve(
        root,
        "." + (path === "/" ? "/index.html" : decodeURIComponent(path)),
      );
      if (!file.startsWith(root + "/")) throw new Refusal("Not found.", 404);
      const mime = {
        ".html": "text/html",
        ".js": "text/javascript",
        ".css": "text/css",
        ".png": "image/png",
        ".svg": "image/svg+xml",
      };
      send(
        200,
        await readFile(file),
        mime[extname(file)] ?? "application/octet-stream",
      );
      return;
    }
    if (req.method !== "POST") throw new Refusal("Method not supported.", 405);
    if (
      req.headers["x-csrf-token"] !== csrf ||
      (req.headers.origin && req.headers.origin !== origin) ||
      req.headers["sec-fetch-site"] === "cross-site"
    )
      throw new Refusal("Refresh this local page before continuing.", 403);
    const input = await json(req);
    if (path === "/api/book") {
      const r = store.book(input, req.headers["idempotency-key"]);
      send(r.replayed ? 200 : 201, r);
      return;
    }
    if (path === "/api/manage") {
      if (!input || typeof input !== "object")
        throw new Refusal("Use your private management link.");
      const b =
        input.kind === "read" || input.kind === "calendar"
          ? store.access(input.id, input.token)
          : store.change(input.id, input.token, input);
      if (input.kind === "calendar") {
        res.setHeader(
          "Content-Disposition",
          'attachment; filename="slotharbor-appointment.ics"',
        );
        send(200, calendar(b, b.updated), "text/calendar; charset=utf-8");
        return;
      }
      send(200, {
        booking: b,
        history: store.history(b.id),
        notifications: store.mail(b.id),
      });
      return;
    }
    if (path === "/api/staff/login") {
      const since = Date.now() - 60000;
      while (attempts[0] < since) attempts.shift();
      if (attempts.length >= 10)
        throw new Refusal(
          "Wait a minute before trying the studio code again.",
          429,
        );
      attempts.push(Date.now());
      const token = store.login(input?.code);
      attempts.length = 0;
      res.setHeader(
        "Set-Cookie",
        "studio=" + token + "; HttpOnly; SameSite=Strict; Path=/; Max-Age=7200",
      );
      send(200, { staff: true });
      return;
    }
    if (path === "/api/staff/logout") {
      store.logout(cookie(req));
      res.setHeader(
        "Set-Cookie",
        "studio=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0",
      );
      send(200, { staff: false });
      return;
    }
    throw new Refusal("Not found.", 404);
  } catch (e) {
    send(e.status ?? (e.code === "ENOENT" ? 404 : 422), {
      detail:
        e.code === "ENOENT"
          ? "Not found."
          : (e.message ?? "Local action refused."),
    });
  }
});
await new Promise((ok, no) => {
  server.once("error", no);
  server.listen(8801, "127.0.0.1", ok);
});
try {
  const fixed = process.env.SLOTHARBOR_DEMO_TIME;
  if (fixed && !Number.isFinite(Date.parse(fixed)))
    throw Error("Invalid explicit demo clock.");
  store = new Store(
    process.env.SLOTHARBOR_WORKSPACE,
    fixed ? () => Date.parse(fixed) : Date.now,
  );
  mailer = new Mailer(store);
  ready = true;
  console.log(
    "Open Hours ready on " +
      origin +
      ". Private studio access is in the ignored workspace staff-access.txt.",
  );
} catch (e) {
  server.close();
  throw e;
}
const timer = setInterval(() => mailer.tick(), 250);
async function stop() {
  if (closing) return;
  closing = true;
  clearInterval(timer);
  server.close(async () => {
    while (mailer.busy) await new Promise((r) => setTimeout(r, 50));
    mailer.close();
    store.close();
    process.exit(0);
  });
}
process.on("SIGTERM", stop);
process.on("SIGINT", stop);
