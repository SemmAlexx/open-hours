import { test, expect, APIRequestContext } from "@playwright/test";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import ICAL from "ical.js";
const base = "http://127.0.0.1:8801";
let privateBooking: { id: string; token: string },
  originalStart: string,
  raceStart: string;
async function config(r: APIRequestContext) {
  return (await r.get("/api/config")).json();
}
async function post(
  r: APIRequestContext,
  path: string,
  input: unknown,
  extra: Record<string, string> = {},
) {
  const c = await config(r);
  return r.post(path, {
    headers: { Origin: base, "X-CSRF-Token": c.csrf, ...extra },
    data: input,
  });
}
async function available(r: APIRequestContext) {
  return (await r.get("/api/availability?service=intro")).json();
}
async function managed(r: APIRequestContext) {
  return (
    await post(r, "/api/manage", { ...privateBooking, kind: "read" })
  ).json();
}
const managementUrl = () =>
  "/#manage=" + privateBooking.id + "." + privateBooking.token;
const booking = (start: string) => ({
  service: "intro",
  start,
  zone: "America/New_York",
  name: "Synthetic Guest",
  email: "guest@example.invalid",
  notes: "Synthetic test only",
});
test.describe.configure({ mode: "serial" });
test("studio offers server-generated sessions, studio dates and available instants", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await expect(
    page.getByRole("heading", { name: "Session summary" }),
  ).toBeVisible();
  const a = await available(request);
  expect(a.days.find((d: any) => d.slots.length).slots[0].start).toBe(
    "2027-03-01T14:00:00Z",
  );
  await expect(
    page.getByRole("button", { name: "Continue to your details" }),
  ).toBeDisabled();
  await mkdir(".artifacts/screenshots", { recursive: true });
  await page.screenshot({
    path: ".artifacts/screenshots/booking.png",
    fullPage: true,
  });
});
test("calendar dates follow real availability and clear a prior time selection", async ({
  page,
  request,
}) => {
  const data = await available(request);
  const next = data.days.find(
    (d: any) => d.date !== "2027-03-01" && d.slots.length,
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Book 9:00 AM", exact: true }).click();
  const name = new Intl.DateTimeFormat("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(next.date + "T12:00:00Z"));
  await page
    .getByRole("button", { name: "Choose date " + name, exact: true })
    .click();
  await expect(page.getByLabel("Studio date", { exact: true })).toHaveValue(
    next.date,
  );
  await expect(page.locator(".slots button.selected")).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "Continue to your details", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("button", {
      name: "Choose date Sat, Mar 6, 2027",
      exact: true,
    }),
  ).toBeDisabled();
});
test("changing display zone preserves the selected instant and shows local dates", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByRole("button", { name: "Book 9:00 AM", exact: true }).click();
  await page
    .getByLabel("Your time zone", { exact: true })
    .selectOption("Europe/Kyiv");
  await expect(page.locator(".slots button.selected")).toContainText("4:00 PM");
  await page.getByRole("button", { name: "Continue to your details" }).click();
  await expect(page.locator(".detail-summary")).toContainText("4:00 PM");
});
test("browser booking confirms one record and actual SMTP acceptance", async ({
  page,
  request,
}) => {
  await page.goto("/");
  await page
    .getByLabel("Your time zone", { exact: true })
    .selectOption("Europe/Kyiv");
  await page.locator(".slots button").first().click();
  await page.getByRole("button", { name: "Continue to your details" }).click();
  await page.getByLabel("Your name", { exact: true }).fill("Casey Example");
  await page
    .getByLabel("Email address", { exact: true })
    .fill("casey@example.invalid");
  await page
    .getByLabel("A little context", { exact: true })
    .fill("Synthetic first-project planning session.");
  const response = page.waitForResponse(
    (r) => r.url().endsWith("/api/book") && r.request().method() === "POST",
  );
  await page
    .getByRole("button", { name: "Confirm appointment", exact: true })
    .click();
  const result = await (await response).json();
  privateBooking = { id: result.booking.id, token: result.token };
  originalStart = new Date(result.booking.start).toISOString();
  expect(result.booking.start).toBe(Date.parse("2027-03-01T14:00:00Z"));
  await expect(
    page.getByRole("heading", { name: "See you at the studio.", exact: true }),
  ).toBeVisible();
  await expect
    .poll(async () => (await managed(request)).notifications[0].status)
    .toBe("accepted");
  await page
    .getByRole("button", { name: "Refresh receipt", exact: false })
    .click();
  await expect(page.locator(".delivery-status")).toContainText(
    "Accepted by the local SMTP inbox",
  );
  await page.screenshot({
    path: ".artifacts/screenshots/confirmed.png",
    fullPage: true,
  });
});
test("calendar download is a real parseable UTC snapshot with stable UID", async ({
  page,
}) => {
  await page.goto(managementUrl());
  const wait = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Download calendar file", exact: false })
    .click();
  const dl = await wait;
  expect(dl.suggestedFilename()).toBe("slotharbor-appointment.ics");
  const path = await dl.path();
  const event = new ICAL.Component(
    ICAL.parse(await readFile(path!, "utf8")),
  ).getFirstSubcomponent("vevent");
  expect(event.getFirstPropertyValue("uid")).toBe(
    privateBooking.id + "@slotharbor.invalid",
  );
  expect(event.getFirstPropertyValue("dtstart").toJSDate().toISOString()).toBe(
    originalStart,
  );
  expect(event.getFirstPropertyValue("sequence")).toBe(0);
});
test("eighteen concurrent HTTP requests for one slot produce one reservation", async ({
  request,
}) => {
  const a = await available(request);
  raceStart = a.days.find((d: any) => d.slots.length).slots[1].start;
  const responses = await Promise.all(
    Array.from({ length: 18 }, (_, i) =>
      post(request, "/api/book", booking(raceStart), {
        "Idempotency-Key": "concurrent-client-request-" + i,
      }),
    ),
  );
  const codes = responses.map((r) => r.status());
  expect(codes.filter((c) => c === 201).length).toBe(1);
  expect(codes.filter((c) => c === 409).length).toBe(17);
  await writeFile(
    ".artifacts/http-contention.json",
    JSON.stringify(
      { requests: 18, created: 1, conflicts: 17, start: raceStart },
      null,
      2,
    ) + "\n",
  );
});
test("same request identifier retries without another booking or notification", async ({
  request,
}) => {
  const a = await available(request);
  const slot = a.days.find((d: any) => d.slots.length).slots[0];
  const input = booking(slot.start),
    key = "idempotent-browser-request-01";
  const first = await post(request, "/api/book", input, {
    "Idempotency-Key": key,
  });
  expect(first.status()).toBe(201);
  const x = await first.json();
  const next = await post(request, "/api/book", input, {
    "Idempotency-Key": key,
  });
  expect(next.status()).toBe(200);
  expect((await next.json()).booking.id).toBe(x.booking.id);
  const m = await (
    await post(request, "/api/manage", {
      id: x.booking.id,
      token: x.token,
      kind: "read",
    })
  ).json();
  expect(m.notifications.length).toBe(1);
  expect(
    (
      await post(
        request,
        "/api/book",
        { ...input, name: "Changed person" },
        { "Idempotency-Key": key },
      )
    ).status(),
  ).toBe(409);
});
test("failed reschedule preserves the original confirmed time", async ({
  request,
}) => {
  const response = await post(request, "/api/manage", {
    ...privateBooking,
    kind: "reschedule",
    version: 1,
    start: raceStart,
  });
  expect(response.status()).toBe(409);
  const m = await managed(request);
  expect(new Date(m.booking.start).toISOString()).toBe(originalStart);
  expect(m.booking.version).toBe(1);
  expect(m.history.length).toBe(1);
});
test("customer reschedules in the browser and releases the previous interval", async ({
  page,
  request,
}) => {
  await page.goto(managementUrl());
  await page.getByRole("button", { name: "Reschedule", exact: true }).click();
  await page.locator(".slots button").first().click();
  await page
    .getByRole("button", { name: "Confirm new time", exact: false })
    .click();
  await expect(page.getByRole("status")).toContainText("moved to the new time");
  const m = await managed(request);
  expect(m.booking.version).toBe(2);
  expect(new Date(m.booking.start).toISOString()).not.toBe(originalStart);
  const a = await available(request);
  expect(
    a.days.some((d: any) =>
      d.slots.some(
        (s: any) => Date.parse(s.start) === Date.parse(originalStart),
      ),
    ),
  ).toBe(true);
  await expect
    .poll(async () => (await managed(request)).notifications.at(-1).status)
    .toBe("accepted");
  await page.screenshot({
    path: ".artifacts/screenshots/rescheduled.png",
    fullPage: true,
  });
});
test("invalid management capability and stale version cannot alter a booking", async ({
  request,
}) => {
  expect(
    (
      await post(request, "/api/manage", {
        ...privateBooking,
        token: privateBooking.token + "x",
        kind: "read",
      })
    ).status(),
  ).toBe(404);
  expect(
    (
      await post(request, "/api/manage", {
        ...privateBooking,
        version: 1,
        kind: "cancel",
      })
    ).status(),
  ).toBe(409);
  expect((await managed(request)).booking.status).toBe("confirmed");
});
test("cancellation is explicit, releases the slot and produces a cancelled calendar", async ({
  page,
  request,
}) => {
  const before = await managed(request);
  await page.goto(managementUrl());
  await page
    .getByRole("button", { name: "Cancel appointment", exact: true })
    .click();
  await expect(
    page.getByRole("group", { name: "Confirm cancellation" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Keep appointment", exact: true })
    .click();
  expect((await managed(request)).booking.status).toBe("confirmed");
  await page
    .getByRole("button", { name: "Cancel appointment", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Yes, cancel appointment", exact: true })
    .click();
  await expect(
    page.getByRole("heading", {
      name: "A little room, returned.",
      exact: true,
    }),
  ).toBeVisible();
  const after = await managed(request);
  expect(after.booking.status).toBe("cancelled");
  expect(after.booking.version).toBe(3);
  const a = await available(request);
  expect(
    a.days.some((d: any) =>
      d.slots.some((s: any) => Date.parse(s.start) === before.booking.start),
    ),
  ).toBe(true);
  const ics = await (
    await post(request, "/api/manage", { ...privateBooking, kind: "calendar" })
  ).text();
  const event = new ICAL.Component(ICAL.parse(ics)).getFirstSubcomponent(
    "vevent",
  );
  expect(event.getFirstPropertyValue("status")).toBe("CANCELLED");
  expect(event.getFirstPropertyValue("sequence")).toBe(2);
  await expect
    .poll(async () => (await managed(request)).notifications.at(-1).status)
    .toBe("accepted");
});
test("staff and inbox data require generated credentials; sign-out revokes access", async ({
  page,
  request,
}) => {
  expect((await request.get("/api/staff/bookings")).status()).toBe(401);
  expect((await request.get("http://127.0.0.1:8802/messages")).status()).toBe(
    403,
  );
  await page.goto("/");
  await page.getByRole("button", { name: "Studio desk", exact: false }).click();
  await page
    .getByLabel("Private studio code", { exact: true })
    .fill("incorrect");
  await page
    .getByRole("button", { name: "Open studio desk", exact: false })
    .click();
  await expect(page.getByRole("alert")).toContainText(
    "Check the private studio access code",
  );
  const directory = (
    await readFile(".artifacts/last-test-workspace.txt", "utf8")
  ).trim();
  const code = await readFile(directory + "/staff-access.txt", "utf8");
  await page.getByLabel("Private studio code", { exact: true }).fill(code);
  await page
    .getByRole("button", { name: "Open studio desk", exact: false })
    .click();
  await expect(
    page.getByRole("heading", { name: "Appointment ledger", exact: true }),
  ).toBeVisible();
  await expect(page.locator(".mail-item").first()).toBeVisible();
  await page.screenshot({
    path: ".artifacts/screenshots/studio-desk.png",
    fullPage: true,
  });
  const m = await managed(request);
  const safe = {
    scope:
      "Actual local SMTP acceptance only. Synthetic contact; capability and cookie values excluded.",
    booking: {
      id: m.booking.id,
      status: m.booking.status,
      version: m.booking.version,
      start: m.booking.start,
      end: m.booking.end,
    },
    history: m.history,
    notifications: m.notifications,
  };
  await writeFile(
    ".artifacts/booking-evidence.json",
    JSON.stringify(safe, null, 2) + "\n",
  );
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await expect(
    page.getByRole("heading", { name: "Studio access", exact: true }),
  ).toBeVisible();
});
test("same-origin, request format, timestamp and contact boundaries are enforced", async ({
  request,
}) => {
  expect((await request.post("/api/book", { data: {} })).status()).toBe(403);
  expect(
    (
      await post(
        request,
        "/api/book",
        {},
        { Origin: "https://untrusted.invalid" },
      )
    ).status(),
  ).toBe(403);
  expect(
    (
      await post(request, "/api/book", "x", { "Content-Type": "text/plain" })
    ).status(),
  ).toBe(415);
  expect(
    (
      await post(request, "/api/book", Buffer.from("{"), {
        "Content-Type": "application/json",
      })
    ).status(),
  ).toBe(400);
  expect(
    (await post(request, "/api/book", { padding: "x".repeat(17000) })).status(),
  ).toBe(413);
  expect(
    (
      await post(
        request,
        "/api/book",
        { ...booking("2027-03-01T09:00:00"), name: "x\r\nInjected: bad" },
        { "Idempotency-Key": "invalid-body-request-01" },
      )
    ).status(),
  ).toBe(422);
  expect((await request.delete("/api/config")).status()).toBe(405);
  const r = await request.get("/");
  expect(r.headers()["referrer-policy"]).toBe("no-referrer");
  expect(r.headers()["content-security-policy"]).toContain(
    "frame-ancestors 'none'",
  );
});
for (const width of [1440, 768, 390, 320])
  test(
    "public, management and studio sign-in views fit " + width + "px",
    async ({ page }) => {
      await page.setViewportSize({ width, height: 950 });
      await page.goto("/");
      await expect(
        page.getByRole("heading", { name: "Session summary" }),
      ).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      if (width === 390)
        await page.screenshot({
          path: ".artifacts/screenshots/mobile.png",
          fullPage: true,
        });
      await page
        .getByRole("button", { name: "How it works", exact: true })
        .click();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page.goto(managementUrl());
      await expect(
        page.getByRole("heading", {
          name: "A little room, returned.",
          exact: true,
        }),
      ).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      await page
        .getByRole("button", { name: "Studio desk", exact: false })
        .click();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    },
  );
test("record an actual booking, change, cancellation and local inbox walkthrough", async ({
  browser,
  request,
}) => {
  test.setTimeout(60000);
  const context = await browser.newContext({
    viewport: { width: 1365, height: 900 },
    reducedMotion: "reduce",
    recordVideo: {
      dir: ".artifacts/walkthrough",
      size: { width: 1365, height: 900 },
    },
  });
  const page = await context.newPage();
  try {
    await page.goto("/");
    await page.getByRole("heading", { name: "Session summary" }).waitFor();
    await page.waitForTimeout(2000);
    await page
      .getByRole("button", { name: "Project review", exact: false })
      .click();
    await page
      .getByLabel("Your time zone", { exact: true })
      .selectOption("Europe/Kyiv");
    await page
      .getByLabel("Studio date", { exact: true })
      .selectOption({ index: 1 });
    await page.locator(".slots button").first().click();
    await page.waitForTimeout(1400);
    await page
      .getByRole("button", { name: "Continue to your details" })
      .click();
    await page.getByLabel("Your name", { exact: true }).fill("Jordan Demo");
    await page
      .getByLabel("Email address", { exact: true })
      .fill("jordan@example.invalid");
    await page
      .getByLabel("A little context", { exact: true })
      .fill("Synthetic project review for the recorded walkthrough.");
    await page.waitForTimeout(1700);
    const response = page.waitForResponse(
      (r) => r.url().endsWith("/api/book") && r.request().method() === "POST",
    );
    await page
      .getByRole("button", { name: "Confirm appointment", exact: true })
      .click();
    const b = await (await response).json();
    await page
      .getByRole("heading", { name: "See you at the studio.", exact: true })
      .waitFor();
    await expect
      .poll(async () => {
        const m = await (
          await post(request, "/api/manage", {
            id: b.booking.id,
            token: b.token,
            kind: "read",
          })
        ).json();
        return m.notifications[0].status;
      })
      .toBe("accepted");
    await page
      .getByRole("button", { name: "Refresh receipt", exact: false })
      .click();
    await page.waitForTimeout(2200);
    await page.getByRole("button", { name: "Reschedule", exact: true }).click();
    await page.locator(".slots button").last().click();
    await page.waitForTimeout(1400);
    await page
      .getByRole("button", { name: "Confirm new time", exact: false })
      .click();
    await expect(page.getByRole("status")).toContainText(
      "moved to the new time",
    );
    await page.waitForTimeout(1900);
    await page
      .getByRole("button", { name: "Cancel appointment", exact: true })
      .click();
    await page.waitForTimeout(1200);
    await page
      .getByRole("button", { name: "Yes, cancel appointment", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "A little room, returned.", exact: true })
      .waitFor();
    await page.waitForTimeout(1900);
    await page
      .getByRole("button", { name: "Studio desk", exact: false })
      .click();
    const directory = (
      await readFile(".artifacts/last-test-workspace.txt", "utf8")
    ).trim();
    await page
      .getByLabel("Private studio code", { exact: true })
      .fill(await readFile(directory + "/staff-access.txt", "utf8"));
    await page
      .getByRole("button", { name: "Open studio desk", exact: false })
      .click();
    await page
      .getByRole("heading", { name: "Appointment ledger", exact: true })
      .waitFor();
    await page
      .getByRole("heading", { name: "Captured SMTP messages", exact: true })
      .scrollIntoViewIfNeeded();
    await page.waitForTimeout(2300);
  } finally {
    await context.close();
    const video = await page.video()?.path();
    if (video)
      await writeFile(".artifacts/walkthrough.webm", await readFile(video));
  }
});
