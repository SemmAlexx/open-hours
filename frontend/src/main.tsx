import React, { useEffect, useState, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  CaretLeftIcon,
  CaretRightIcon,
  RadioButtonIcon,
  CircleIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  XCircleIcon,
  ClockIcon,
  EnvelopeSimpleIcon,
} from "@phosphor-icons/react";
import "./style.css";
type Service = {
  id: string;
  name: string;
  duration: number;
  description: string;
  tag: string;
};
type Slot = { start: string; end: string; studioDate: string };
type Day = { date: string; slots: Slot[] };
type Booking = {
  id: string;
  service: string;
  start: number;
  end: number;
  status: string;
  version: number;
  name: string;
  email: string;
  notes: string;
  zone: string;
};
type Notification = {
  id: string;
  booking: string;
  version: number;
  kind: string;
  status: string;
  attempts: number;
  response: string | null;
};
type Config = {
  csrf: string;
  services: Service[];
  policy: {
    zone: string;
    buffer: number;
    leadMinutes: number;
    horizonDays: number;
  };
  now: number;
  demoClock: boolean;
  staff: boolean;
};
type Managed = {
  booking: Booking;
  history: { kind: string; version: number; created: number }[];
  notifications: Notification[];
};
const zones = [
  "America/New_York",
  "Europe/Kyiv",
  "Europe/London",
  "America/Los_Angeles",
  "Asia/Tokyo",
];
const dateAt = (
  time: string | number,
  zone: string,
  opts: Intl.DateTimeFormatOptions,
) =>
  new Intl.DateTimeFormat("en-US", { timeZone: zone, ...opts }).format(
    new Date(time),
  );
const timeAt = (time: string | number, zone: string) =>
  dateAt(time, zone, { hour: "numeric", minute: "2-digit" });
async function api(path: string, init?: RequestInit) {
  const r = await fetch(path, init);
  const x = await r.json();
  if (!r.ok)
    throw Object.assign(Error(x.detail ?? "Local action refused."), {
      status: r.status,
    });
  return x;
}
function App() {
  const [config, setConfig] = useState<Config | null>(null),
    [view, setView] = useState("booking"),
    [serviceId, setService] = useState("intro"),
    [days, setDays] = useState<Day[]>([]),
    [date, setDate] = useState(""),
    [calendarMonth, setCalendarMonth] = useState(""),
    [slot, setSlot] = useState<Slot | null>(null),
    [zone, setZone] = useState("America/New_York"),
    [step, setStep] = useState(1),
    [name, setName] = useState(""),
    [email, setEmail] = useState(""),
    [notes, setNotes] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [managed, setManaged] = useState<Managed | null>(null),
    [cap, setCap] = useState<{ id: string; token: string } | null>(null),
    [changing, setChanging] = useState(false),
    [confirmCancel, setConfirmCancel] = useState(false),
    [code, setCode] = useState(""),
    [staff, setStaff] = useState<{
      bookings: Booking[];
      notifications: Notification[];
    } | null>(null),
    [messages, setMessages] = useState<
      {
        id: number;
        subject: string;
        recipients: string[];
        raw: string;
        created: number;
      }[]
    >([]),
    [selectedMail, setSelectedMail] = useState<number | null>(null);
  const requestKey = useRef<string | null>(null);
  useEffect(() => {
    requestKey.current = null;
  }, [serviceId, slot?.start, zone, name, email, notes]);
  const service = config?.services.find((s) => s.id === serviceId);
  const selectedDay = days.find((d) => d.date === date);
  const availableDays = days.filter((d) => d.slots.length);
  async function post(
    path: string,
    data: unknown,
    extra: Record<string, string> = {},
  ) {
    if (!config) throw Error("The local workspace is starting.");
    return api(path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-CSRF-Token": config.csrf,
        ...extra,
      },
      body: JSON.stringify(data),
    });
  }
  async function reloadSlots(id = serviceId) {
    const x = await api("/api/availability?service=" + id);
    setDays(x.days);
    setDate(
      (d) =>
        x.days.find((day: Day) => day.date === d && day.slots.length)?.date ??
        x.days.find((day: Day) => day.slots.length)?.date ??
        "",
    );
  }
  useEffect(() => {
    api("/api/config")
      .then(setConfig)
      .catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (config) reloadSlots().catch((e) => setError(e.message));
  }, [config, serviceId]);
  useEffect(() => {
    if (!config) return;
    const open = () => {
      const match = location.hash.match(
        /^#manage=([0-9a-f-]{36})\.([A-Za-z0-9_-]{43})$/,
      );
      if (match) {
        const c = { id: match[1], token: match[2] };
        setCap(c);
        post("/api/manage", { ...c, kind: "read" })
          .then((m) => {
            setManaged(m);
            setService(m.booking.service);
            setZone(m.booking.zone);
            setView("manage");
          })
          .catch((e) => setError(e.message));
      }
    };
    open();
    window.addEventListener("hashchange", open);
    return () => window.removeEventListener("hashchange", open);
  }, [config?.csrf]);
  async function loadManaged(c = cap) {
    if (!c) return;
    const m = await post("/api/manage", { ...c, kind: "read" });
    setManaged(m);
    return m;
  }
  async function book() {
    setBusy(true);
    setError("");
    try {
      if (!slot) return;
      const r = await post(
        "/api/book",
        { service: serviceId, start: slot.start, zone, name, email, notes },
        {
          "Idempotency-Key":
            requestKey.current ?? (requestKey.current = crypto.randomUUID()),
        },
      );
      const c = { id: r.booking.id, token: r.token };
      setCap(c);
      history.replaceState(null, "", "#manage=" + c.id + "." + c.token);
      await loadManaged(c);
      setView("manage");
      setNotice(
        "Your appointment is reserved in this local reference workspace.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Booking refused.");
      if ((e as { status?: number }).status === 409) {
        setStep(1);
        setSlot(null);
        await reloadSlots().catch(() => {});
      }
    } finally {
      setBusy(false);
    }
  }
  async function change(kind: string) {
    if (!managed || !cap) return;
    setBusy(true);
    setError("");
    try {
      const m = await post("/api/manage", {
        ...cap,
        kind,
        version: managed.booking.version,
        ...(kind === "reschedule" ? { start: slot?.start } : {}),
      });
      setManaged(m);
      setChanging(false);
      setConfirmCancel(false);
      setSlot(null);
      await reloadSlots();
      setNotice(
        kind === "cancel"
          ? "Your local appointment has been cancelled."
          : "Your appointment has moved to the new time.",
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Change refused.");
      await loadManaged().catch(() => {});
    } finally {
      setBusy(false);
    }
  }
  async function refreshStaff() {
    const [s, m] = await Promise.all([
      api("/api/staff/bookings"),
      api("/api/staff/inbox"),
    ]);
    setStaff(s);
    setMessages(m);
  }
  async function login() {
    setBusy(true);
    setError("");
    try {
      await post("/api/staff/login", { code });
      setCode("");
      setConfig(config ? { ...config, staff: true } : null);
      await refreshStaff();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Sign-in refused.");
    } finally {
      setBusy(false);
    }
  }
  const visibleMonth =
    calendarMonth || date.slice(0, 7) || days[0]?.date.slice(0, 7) || "";
  const monthKeys = [...new Set(days.map((d) => d.date.slice(0, 7)))].sort();
  const monthPosition = monthKeys.indexOf(visibleMonth);
  const [calendarYear, calendarIndex] = visibleMonth.split("-").map(Number);
  const calendarStart = visibleMonth
    ? new Date(Date.UTC(calendarYear, calendarIndex - 1, 1)).getUTCDay()
    : 0;
  const calendarLength = visibleMonth
    ? new Date(Date.UTC(calendarYear, calendarIndex, 0)).getUTCDate()
    : 0;
  const fullStudioDate = (value: string) =>
    value
      ? dateAt(value + "T12:00:00Z", "UTC", {
          weekday: "short",
          month: "short",
          day: "numeric",
          year: "numeric",
        })
      : "Choose a date";
  const booker = (
    <section
      className={
        "booking-card " +
        (step === 1 || changing ? "calendar-mode" : "details-mode")
      }
    >
      <div className="card-heading">
        <span className="step-label">
          {changing
            ? "CHOOSE A NEW TIME"
            : step === 1
              ? "01 / CHOOSE YOUR SESSION"
              : "02 / YOUR DETAILS"}
        </span>
        <span className="available-tag">
          <i />
          Live local availability
        </span>
      </div>
      {step === 1 || changing ? (
        <>
          <aside className="session-summary">
            <p className="calendar-eyebrow">Book a session</p>
            {changing ? <h2>Session summary</h2> : <h1>Session summary</h1>}
            <p className="session-description">
              Choose a session type and length.
            </p>
            <div className="session-options" aria-label="Session types">
              {config?.services.map((s) => (
                <button
                  key={s.id}
                  disabled={changing || busy}
                  aria-pressed={serviceId === s.id}
                  className={
                    "session " + (serviceId === s.id ? "selected" : "")
                  }
                  onClick={() => {
                    setService(s.id);
                    setSlot(null);
                    setError("");
                  }}
                >
                  {serviceId === s.id ? (
                    <RadioButtonIcon size={22} aria-hidden="true" />
                  ) : (
                    <CircleIcon size={22} aria-hidden="true" />
                  )}
                  <strong>{s.name}</strong>
                  <small>{s.duration} min</small>
                </button>
              ))}
            </div>
            <label className="zone-label">
              Time zone
              <select
                aria-label="Your time zone"
                value={zone}
                disabled={busy}
                onChange={(e) => setZone(e.target.value)}
              >
                {zones.map((z) => (
                  <option key={z} value={z}>
                    {z.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
            </label>
            <dl className="session-recap">
              <dt>Session</dt>
              <dd>
                {service?.name} · {service?.duration} min
              </dd>
              <dt>Studio date</dt>
              <dd>{fullStudioDate(date)}</dd>
              <dt>Time in your zone</dt>
              <dd>
                {slot
                  ? `${timeAt(slot.start, zone)} (${zone.replaceAll("_", " ")})`
                  : "Choose an available time"}
              </dd>
            </dl>
          </aside>
          <section className="date-calendar" aria-label="Booking calendar">
            <p className="calendar-eyebrow">Select a date</p>
            <div className="calendar-heading">
              <h2>
                {visibleMonth
                  ? dateAt(visibleMonth + "-01T12:00:00Z", "UTC", {
                      month: "long",
                      year: "numeric",
                    })
                  : "Loading calendar…"}
              </h2>
              <div>
                <button
                  aria-label="Previous month"
                  disabled={busy || monthPosition <= 0}
                  onClick={() => setCalendarMonth(monthKeys[monthPosition - 1])}
                >
                  <CaretLeftIcon size={23} />
                </button>
                <button
                  aria-label="Next month"
                  disabled={
                    busy ||
                    monthPosition < 0 ||
                    monthPosition >= monthKeys.length - 1
                  }
                  onClick={() => setCalendarMonth(monthKeys[monthPosition + 1])}
                >
                  <CaretRightIcon size={23} />
                </button>
              </div>
            </div>
            <div className="calendar-weekdays" aria-hidden="true">
              {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>
            <div className="calendar-days">
              {Array.from({ length: calendarStart }, (_, i) => (
                <span aria-hidden="true" key={"blank-" + i} />
              ))}
              {Array.from({ length: calendarLength }, (_, i) => {
                const key = visibleMonth + "-" + String(i + 1).padStart(2, "0");
                const available = !!days.find((d) => d.date === key)?.slots
                  .length;
                return (
                  <button
                    key={key}
                    className={
                      "calendar-day " + (date === key ? "selected" : "")
                    }
                    aria-label={"Choose date " + fullStudioDate(key)}
                    aria-pressed={date === key}
                    disabled={!available || busy}
                    onClick={() => {
                      setDate(key);
                      setSlot(null);
                    }}
                  >
                    {i + 1}
                  </button>
                );
              })}
            </div>
            <div className="calendar-footer">
              <p>
                Dates follow the studio schedule in{" "}
                {config?.policy.zone.replaceAll("_", " ") ?? "America/New York"}
                . Unavailable dates cannot be selected.
              </p>
              <label>
                Studio date
                <select
                  aria-label="Studio date"
                  value={date}
                  disabled={busy}
                  onChange={(e) => {
                    setDate(e.target.value);
                    setCalendarMonth(e.target.value.slice(0, 7));
                    setSlot(null);
                  }}
                >
                  {availableDays.map((d) => (
                    <option value={d.date} key={d.date}>
                      {fullStudioDate(d.date)}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </section>
          <section
            className={
              "time-selection " +
              (zone !== config?.policy.zone ? "foreign-zone" : "")
            }
            aria-label="Choose a time"
          >
            <p className="calendar-eyebrow">Available times</p>
            <h2>
              {zone !== config?.policy.zone ? "Studio date · " : ""}
              {fullStudioDate(date)}
            </h2>
            <p className="time-description">
              Choose a start time for your {service?.duration}-minute session.
            </p>
            <div className="slots" aria-label="Available times">
              {selectedDay?.slots.map((t) => (
                <button
                  key={t.start}
                  disabled={busy}
                  aria-label={"Book " + timeAt(t.start, zone)}
                  aria-pressed={slot?.start === t.start}
                  className={slot?.start === t.start ? "selected" : ""}
                  onClick={() => setSlot(t)}
                >
                  <span>{timeAt(t.start, zone)}</span>
                  <small>
                    {dateAt(t.start, zone, { month: "short", day: "numeric" })}
                  </small>
                </button>
              ))}
            </div>
            {!selectedDay?.slots.length && (
              <p className="empty">
                No slots currently available. Try a different session or studio
                date.
              </p>
            )}
            <p className="time-note">
              <ClockIcon size={19} aria-hidden="true" />
              {config?.policy.buffer}-minute studio buffer between sessions.
              Slots are rechecked when you confirm.
            </p>
            <button
              className="primary full"
              disabled={!slot || busy}
              onClick={() => (changing ? change("reschedule") : setStep(2))}
            >
              {changing ? "Confirm new time" : "Continue to your details"}
              <ArrowRightIcon size={22} aria-hidden="true" />
            </button>
            {changing && (
              <button
                className="text-button full"
                onClick={() => {
                  setChanging(false);
                  setSlot(null);
                }}
              >
                Keep my current appointment
              </button>
            )}
          </section>
        </>
      ) : (
        <>
          <button className="text-button back" onClick={() => setStep(1)}>
            ← Choose another time
          </button>
          <div className="detail-summary">
            <span>YOUR SELECTED SESSION</span>
            <h2>{service?.name}</h2>
            <p>
              {slot &&
                dateAt(slot.start, zone, {
                  weekday: "long",
                  month: "long",
                  day: "numeric",
                })}{" "}
              · {slot && timeAt(slot.start, zone)}
            </p>
            <small>
              {service?.duration} min · {zone.replaceAll("_", " ")}
            </small>
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              book();
            }}
          >
            <label>
              Your name
              <input
                autoComplete="name"
                required
                minLength={2}
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                aria-label="Your name"
                placeholder="How should we address you?"
              />
            </label>
            <label>
              Email address
              <input
                type="email"
                autoComplete="email"
                required
                maxLength={200}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                aria-label="Email address"
                placeholder="you@example.invalid"
              />
            </label>
            <label>
              A little context <span>(optional)</span>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                maxLength={1000}
                aria-label="A little context"
                placeholder="What would you like to talk about?"
              />
            </label>
            <div className="email-boundary">
              <EnvelopeSimpleIcon size={20} aria-hidden="true" />
              <p>
                In this reference, confirmation emails go only to the bundled
                local test inbox. No external recipient is contacted.
              </p>
            </div>
            <button
              className="primary full"
              disabled={busy || !slot}
              type="submit"
            >
              {busy ? "Reserving your time…" : "Confirm appointment"}{" "}
              <span aria-hidden="true">→</span>
            </button>
          </form>
        </>
      )}
    </section>
  );
  return (
    <div className="page">
      <div className="demo-banner">
        <span>LOCAL REFERENCE</span>
        <p>
          Synthetic studio · Local SMTP only ·{" "}
          {config?.demoClock
            ? "Fixed test clock: " +
              new Date(config.now).toISOString().slice(0, 10)
            : "No real-world appointments or payments"}
        </p>
      </div>
      <header>
        <a className="brand" href="/">
          SlotHarbor
        </a>
        <nav aria-label="Main navigation">
          <button
            onClick={() => {
              setView("booking");
              setStep(1);
              setChanging(false);
              setError("");
            }}
          >
            Book a session
          </button>
          <button onClick={() => setView("about")}>How it works</button>
          <button
            className="desk-link"
            onClick={() => {
              setView("staff");
              setError("");
              if (config?.staff)
                refreshStaff().catch((e) => setError(e.message));
            }}
          >
            Studio desk <ArrowRightIcon size={18} aria-hidden="true" />
          </button>
        </nav>
      </header>
      <main>
        {error && (
          <div className="alert" role="alert">
            <strong>We could not complete that action.</strong>
            <p>{error}</p>
            <button onClick={() => setError("")}>Dismiss</button>
          </div>
        )}
        {notice && (
          <div className="notice" role="status">
            ✓ {notice}
            <button
              aria-label="Dismiss notification"
              onClick={() => setNotice("")}
            >
              ×
            </button>
          </div>
        )}
        {view === "booking" && <div className="booking-layout">{booker}</div>}
        {view === "manage" && managed && !changing && (
          <section className="confirmation">
            <span className={"confirmation-icon " + managed.booking.status}>
              {managed.booking.status === "cancelled" ? (
                <XCircleIcon size={40} aria-hidden="true" />
              ) : (
                <CheckCircleIcon size={40} aria-hidden="true" />
              )}
            </span>
            <p className="eyebrow">
              {managed.booking.status === "cancelled"
                ? "APPOINTMENT CANCELLED"
                : "YOUR TIME IS RESERVED"}
            </p>
            <h1>
              {managed.booking.status === "cancelled"
                ? "A little room, returned."
                : "See you at the studio."}
            </h1>
            <p className="confirmation-intro">
              {managed.booking.status === "cancelled"
                ? "This local booking no longer occupies the studio schedule."
                : "This is a confirmed local reference booking. Keep this private page to manage it."}
            </p>
            <div className="booking-receipt">
              <div className="receipt-service">
                <ClockIcon size={24} aria-hidden="true" />
                <div>
                  <h2>
                    {
                      config?.services.find(
                        (s) => s.id === managed.booking.service,
                      )?.name
                    }
                  </h2>
                  <p>
                    {dateAt(managed.booking.start, zone, {
                      weekday: "long",
                      month: "long",
                      day: "numeric",
                    })}
                  </p>
                </div>
                <b>
                  {
                    config?.services.find(
                      (s) => s.id === managed.booking.service,
                    )?.duration
                  }{" "}
                  min
                </b>
              </div>
              <div className="receipt-time">
                <strong>
                  {timeAt(managed.booking.start, zone)} –{" "}
                  {timeAt(managed.booking.end, zone)}
                </strong>
                <span>{zone.replaceAll("_", " ")}</span>
              </div>
              <div className="receipt-person">
                <span>Reserved for</span>
                <strong>{managed.booking.name}</strong>
                <small>{managed.booking.email}</small>
              </div>
              <div className="receipt-meta">
                <span>
                  Version {managed.booking.version} · {managed.booking.status}
                </span>
                <code>{managed.booking.id.slice(0, 8)}</code>
              </div>
            </div>
            <div className="manage-actions">
              <button
                className="secondary"
                onClick={async () => {
                  if (!cap) return;
                  try {
                    const r = await fetch("/api/manage", {
                      method: "POST",
                      headers: {
                        "Content-Type": "application/json",
                        "X-CSRF-Token": config!.csrf,
                      },
                      body: JSON.stringify({ ...cap, kind: "calendar" }),
                    });
                    if (!r.ok) throw Error("Calendar download refused.");
                    const url = URL.createObjectURL(await r.blob()),
                      a = document.createElement("a");
                    a.href = url;
                    a.download = "slotharbor-appointment.ics";
                    a.click();
                    setTimeout(() => URL.revokeObjectURL(url), 1000);
                  } catch (e) {
                    setError(
                      e instanceof Error ? e.message : "Calendar unavailable.",
                    );
                  }
                }}
              >
                Download calendar file ↗
              </button>
              {managed.booking.status === "confirmed" && (
                <>
                  <button
                    className="secondary"
                    onClick={() => {
                      setChanging(true);
                      setStep(1);
                      setService(managed.booking.service);
                      setSlot(null);
                      reloadSlots(managed.booking.service);
                    }}
                  >
                    Reschedule
                  </button>
                  <button
                    className="text-button cancel-link"
                    onClick={() => setConfirmCancel(true)}
                  >
                    Cancel appointment
                  </button>
                </>
              )}
            </div>
            {confirmCancel && (
              <div
                className="cancel-confirm"
                role="group"
                aria-label="Confirm cancellation"
              >
                <h3>Cancel this appointment?</h3>
                <p>
                  The time will become available again. The previous booking
                  stays in the local history.
                </p>
                <button
                  className="danger"
                  disabled={busy}
                  onClick={() => change("cancel")}
                >
                  Yes, cancel appointment
                </button>
                <button
                  className="text-button"
                  onClick={() => setConfirmCancel(false)}
                >
                  Keep appointment
                </button>
              </div>
            )}
            <div className="delivery-status">
              <div>
                <EnvelopeSimpleIcon size={20} aria-hidden="true" />
                <div>
                  <h3>Local confirmation evidence</h3>
                  <p>
                    {managed.notifications.at(-1)?.status === "accepted"
                      ? "Accepted by the local SMTP inbox. No external email was sent."
                      : "The notification is queued or retrying. Booking status is independent of email delivery."}
                  </p>
                </div>
              </div>
              <button
                className="text-button"
                onClick={() => loadManaged().catch((e) => setError(e.message))}
              >
                Refresh receipt ↻
              </button>
            </div>
            <p className="privacy-note">
              Private management link: anyone with this page link can manage
              this appointment. Calendar files are snapshots, with no
              Google/Outlook synchronization.
            </p>
          </section>
        )}
        {view === "manage" && changing && (
          <div className="reschedule-layout">
            <section className="intro">
              <p className="eyebrow">A CHANGE OF PLANS</p>
              <h1>
                Find a new
                <br />
                <em>moment.</em>
              </h1>
              <p className="intro-copy">
                Your existing appointment stays reserved until a new time is
                successfully confirmed.
              </p>
              <button
                className="text-button"
                onClick={() => setChanging(false)}
              >
                ← Return to my appointment
              </button>
            </section>
            {booker}
          </div>
        )}
        {view === "staff" && (
          <section className="staff-panel">
            <div className="section-title">
              <div>
                <p className="eyebrow">PRIVATE LOCAL WORKSPACE</p>
                <h1>The studio desk.</h1>
                <p>Appointments, versioned changes and actual SMTP receipts.</p>
              </div>
              {config?.staff && (
                <button
                  className="secondary"
                  onClick={async () => {
                    await post("/api/staff/logout", {});
                    setConfig({ ...config, staff: false });
                    setStaff(null);
                    setMessages([]);
                  }}
                >
                  Sign out
                </button>
              )}
            </div>
            {!config?.staff ? (
              <form
                className="staff-login"
                onSubmit={(e) => {
                  e.preventDefault();
                  login();
                }}
              >
                <h2>Studio access</h2>
                <p>
                  The generated local access code is stored in your ignored
                  workspace, in staff-access.txt. It is not a shared
                  demonstration password.
                </p>
                <label>
                  Private studio code
                  <input
                    type="password"
                    autoComplete="current-password"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    aria-label="Private studio code"
                    required
                  />
                </label>
                <button className="primary full" disabled={busy}>
                  Open studio desk →
                </button>
              </form>
            ) : (
              <>
                <div className="staff-stats">
                  <div>
                    <span>Appointments</span>
                    <strong>
                      {staff?.bookings.filter((b) => b.status === "confirmed")
                        .length ?? 0}
                    </strong>
                  </div>
                  <div>
                    <span>Cancelled</span>
                    <strong>
                      {staff?.bookings.filter((b) => b.status === "cancelled")
                        .length ?? 0}
                    </strong>
                  </div>
                  <div>
                    <span>SMTP accepted</span>
                    <strong>
                      {staff?.notifications.filter(
                        (n) => n.status === "accepted",
                      ).length ?? 0}
                    </strong>
                  </div>
                  <button
                    className="secondary"
                    onClick={() =>
                      refreshStaff().catch((e) => setError(e.message))
                    }
                  >
                    Refresh workspace ↻
                  </button>
                </div>
                <h2 className="table-title">Appointment ledger</h2>
                <div className="table-scroll">
                  <table>
                    <thead>
                      <tr>
                        <th>Guest / session</th>
                        <th>Time in New York</th>
                        <th>Status</th>
                        <th>Version</th>
                      </tr>
                    </thead>
                    <tbody>
                      {staff?.bookings.map((b) => (
                        <tr key={b.id}>
                          <td>
                            <strong>{b.name}</strong>
                            <small>
                              {
                                config.services.find((s) => s.id === b.service)
                                  ?.name
                              }{" "}
                              · {b.email}
                            </small>
                          </td>
                          <td>
                            {dateAt(b.start, config.policy.zone, {
                              month: "short",
                              day: "numeric",
                            })}
                            <small>{timeAt(b.start, config.policy.zone)}</small>
                          </td>
                          <td>
                            <span className={"status-chip " + b.status}>
                              {b.status}
                            </span>
                          </td>
                          <td>{b.version}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <h2 className="table-title">Captured SMTP messages</h2>
                <p className="muted">
                  Actual MIME messages received by the separate local SMTP
                  process. No external mailbox is connected.
                </p>
                <div className="mail-layout">
                  <div>
                    {messages.length ? (
                      messages.map((m) => (
                        <button
                          className={
                            "mail-item " +
                            (selectedMail === m.id ? "selected" : "")
                          }
                          key={m.id}
                          onClick={() => setSelectedMail(m.id)}
                        >
                          <EnvelopeSimpleIcon size={20} aria-hidden="true" />
                          <div>
                            <strong>{m.subject}</strong>
                            <small>{m.recipients.join(", ")}</small>
                          </div>
                        </button>
                      ))
                    ) : (
                      <p className="muted">
                        No captured messages yet. Refresh after the first
                        booking.
                      </p>
                    )}
                  </div>
                  <pre className="mime-preview">
                    {messages.find((m) => m.id === selectedMail)?.raw ??
                      "Select a captured message to inspect its original MIME content and calendar attachment."}
                  </pre>
                </div>
              </>
            )}
          </section>
        )}
        {view === "about" && (
          <section className="about">
            <p className="eyebrow">A CLEAR PATH FROM TIME TO CONFIRMATION</p>
            <h1>
              Simple on the surface.
              <br />
              <em>Careful underneath.</em>
            </h1>
            <div className="about-grid">
              {[
                [
                  "01",
                  "Choose a real available time",
                  "The studio works in New York. Your display zone can change without changing the appointment instant. Working hours, breaks, lead time and buffers are enforced by the server.",
                ],
                [
                  "02",
                  "Confirm without overlap",
                  "A SQLite transaction and overlap triggers protect the shared schedule. Retrying the same booking request returns the same record without creating another reservation.",
                ],
                [
                  "03",
                  "Change plans, keep the record",
                  "A private capability link allows versioned rescheduling or cancellation. A stale update is refused. The prior time is released only after a successful change.",
                ],
                [
                  "04",
                  "Inspect delivery evidence",
                  "Confirmation, change and cancellation notifications travel over actual local SMTP. A durable outbox records attempts separately from booking status. Calendar files are downloadable snapshots.",
                ],
              ].map(([n, h, p]) => (
                <article key={n}>
                  <span>{n}</span>
                  <h2>{h}</h2>
                  <p>{p}</p>
                </article>
              ))}
            </div>
            <div className="reference-scope">
              <strong>Reference boundary</strong>
              <p>
                One synthetic studio and host, local storage and local SMTP. No
                real appointments, payment gateway, external video link, Google
                Calendar or Outlook synchronization is provided. Authentication
                and booking links are demonstrated locally; public hosting,
                production privacy controls and independent security review are
                outside this release.
              </p>
            </div>
          </section>
        )}
      </main>
      <footer>
        <a className="brand" href="/">
          SlotHarbor
        </a>
        <p>A clear time. A thoughtful conversation.</p>
        <a
          href="https://github.com/SemmAlexx/slotharbor"
          target="_blank"
          rel="noreferrer"
        >
          Source & handover ↗
        </a>
      </footer>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
