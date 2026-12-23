import vm from "node:vm";
import { TZDate } from "@date-fns/tz";
import ICAL from "ical.js";
import { isTimeZone } from "@/lib/events/schema";

// Turns an ICS feed into the dated rows refresh_calendar_feed stores (spec criteria 9, 10, 13;
// D-08, D-34). Server-side only: ical.js (D-33) is never imported by a client module.
//
// Repeating events are expanded here into single rows inside a window from 60 days ago to 400
// days ahead. Times are expanded on the event's own wall clock and converted to UTC per date,
// so a weekly 16:00 stays 16:00 local across a daylight saving change. Each row is keyed by
// (UID, recurrence id): '' for a one-off event, else the occurrence's original start (UTC ISO,
// or the date for all-day), which is also what a RECURRENCE-ID override names.
//
// It never throws: a VEVENT it cannot read is skipped and counted. A cancelled VEVENT is left out
// as if it had left the feed. The whole parse has a hard limit, so no feed can block the server.

export const WINDOW_PAST_DAYS = 60;
export const WINDOW_FUTURE_DAYS = 400;
export const MAX_EVENTS_PER_FEED = 2000;
export const IMPORTED_TITLE_MAX = 200;
export const IMPORTED_DESCRIPTION_MAX = 5000;
export const IMPORTED_LOCATION_MAX = 300;
export const IMPORTED_UID_MAX = 1000;
export const NO_TITLE = "(No title)";

const DAY_MS = 86_400_000;
const MINUTE_MS = 60_000;
/** A time of day and a zone offset are each under a day. */
const PAST_MARGIN_MS = 2 * DAY_MS;
/** A rule with a tiny step (MINUTELY from years ago) stops here instead of running forever. */
const MAX_ITERATIONS = 50_000;
/** All the rule steps of one feed together; past it the feed is refused as `timeout`. */
const MAX_FEED_ITERATIONS = 500_000;
/** The longest one feed may hold the process; past it the feed is refused as `timeout`. */
const PARSE_LIMIT_MS = 2_000;

export type ImportedEventInput = {
  uid: string;
  recurrenceId: string;
  title: string;
  description: string | null;
  location: string | null;
  startTime: string;
  endTime: string;
  isAllDay: boolean;
};

export type ParseFeedResult =
  | { ok: true; events: ImportedEventInput[]; skipped: number }
  | { ok: false; error: "not_a_calendar" | "too_many_events" | "timeout" };

type Zone = { iana: string } | { vtz: ICAL.Timezone };

type Context = {
  vtimezones: Map<string, ICAL.Timezone>;
  zones: Map<string, Zone | null>;
  floatingZone: string;
  fallbackZone: string;
  /** Set when the event being read used a TZID the feed does not define. */
  warned: boolean;
  /** Rule steps taken so far, over every event of the feed. */
  steps: number;
};

type Span = { startMs: number; endMs: number; isAllDay: boolean };

class TooManyEvents extends Error {}
class TooMuchWork extends Error {}

/** Errors that refuse the whole feed, not only the VEVENT being read. */
function refusesFeed(error: unknown): boolean {
  return error instanceof TooManyEvents || error instanceof TooMuchWork;
}

const pad = (n: number) => String(n).padStart(2, "0");

function dateKey(t: ICAL.Time): string {
  return `${t.year}-${pad(t.month)}-${pad(t.day)}`;
}

function dateMs(t: ICAL.Time): number {
  return Date.UTC(t.year, t.month - 1, t.day);
}

function isUtc(t: ICAL.Time): boolean {
  return t.zone === ICAL.Timezone.utcTimezone || t.zone?.tzid === "UTC";
}

/** An IANA name, also when a producer prefixes it with a path ("/mozilla.org/…/America/New_York"). */
function ianaName(tzid: string): string | null {
  if (isTimeZone(tzid)) return tzid;
  const tail = /([A-Za-z_]+\/[A-Za-z0-9_+-]+)$/.exec(tzid);
  return tail && isTimeZone(tail[1]) ? tail[1] : null;
}

function zoneFor(tzid: string | null, ctx: Context): Zone {
  if (!tzid) return { iana: ctx.floatingZone };
  if (!ctx.zones.has(tzid)) {
    const iana = ianaName(tzid);
    const vtz = ctx.vtimezones.get(tzid);
    ctx.zones.set(tzid, iana ? { iana } : vtz ? { vtz } : null);
  }
  const zone = ctx.zones.get(tzid);
  if (zone) return zone;
  ctx.warned = true;
  return { iana: ctx.fallbackZone };
}

/** The UTC instant of a wall-clock time in the zone its TZID names (or UTC, or floating). */
function toUtcMs(t: ICAL.Time, tzid: string | null, ctx: Context): number {
  if (t.isDate) return dateMs(t);
  if (isUtc(t)) return Date.UTC(t.year, t.month - 1, t.day, t.hour, t.minute, t.second);
  const zone = zoneFor(tzid, ctx);
  if ("iana" in zone) {
    return new TZDate(t.year, t.month - 1, t.day, t.hour, t.minute, t.second, 0, zone.iana).getTime();
  }
  const local = ICAL.Time.fromData(
    { year: t.year, month: t.month, day: t.day, hour: t.hour, minute: t.minute, second: t.second },
    zone.vtz,
  );
  return local.toUnixTime() * 1000;
}

/** A UTC instant as a floating wall-clock time in the zone (so an UNTIL compares like DTSTART). */
function toWallClock(ms: number, tzid: string | null, ctx: Context): ICAL.Time {
  const zone = zoneFor(tzid, ctx);
  if ("iana" in zone) {
    const z = new TZDate(ms, zone.iana);
    return ICAL.Time.fromData({
      year: z.getFullYear(),
      month: z.getMonth() + 1,
      day: z.getDate(),
      hour: z.getHours(),
      minute: z.getMinutes(),
      second: z.getSeconds(),
    });
  }
  const utc = ICAL.Time.fromJSDate(new Date(ms), true);
  const local = utc.convertToZone(zone.vtz);
  return ICAL.Time.fromData({
    year: local.year,
    month: local.month,
    day: local.day,
    hour: local.hour,
    minute: local.minute,
    second: local.second,
  });
}

function propertyTime(vevent: ICAL.Component, name: string): { time: ICAL.Time; tzid: string | null } | null {
  const prop = vevent.getFirstProperty(name);
  if (!prop) return null;
  const value = prop.getFirstValue();
  if (!(value instanceof ICAL.Time)) return null;
  const tzid = prop.getParameter("tzid");
  return { time: value, tzid: typeof tzid === "string" ? tzid : null };
}

/** Start and end of one VEVENT as written (spec criterion 13 for a missing or bad end). */
function spanOf(vevent: ICAL.Component, ctx: Context): Span | null {
  const start = propertyTime(vevent, "dtstart");
  if (!start) return null;
  const end = propertyTime(vevent, "dtend");
  const duration = vevent.getFirstPropertyValue("duration");

  if (start.time.isDate) {
    const startMs = dateMs(start.time);
    if (end) {
      const endMs = dateMs(end.time);
      return endMs > startMs ? { startMs, endMs, isAllDay: true } : null;
    }
    if (duration instanceof ICAL.Duration) {
      const t = start.time.clone();
      t.addDuration(duration);
      return { startMs, endMs: Math.max(dateMs(t), startMs + DAY_MS), isAllDay: true };
    }
    return { startMs, endMs: startMs + DAY_MS, isAllDay: true };
  }

  const startMs = toUtcMs(start.time, start.tzid, ctx);
  if (end) {
    const endMs = toUtcMs(end.time, end.tzid, ctx);
    return endMs > startMs ? { startMs, endMs, isAllDay: false } : null;
  }
  if (duration instanceof ICAL.Duration) {
    return { startMs, endMs: startMs + Math.max(duration.toSeconds() * 1000, MINUTE_MS), isAllDay: false };
  }
  return { startMs, endMs: startMs + MINUTE_MS, isAllDay: false };
}

function cleanText(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  // Postgres text cannot hold NUL. Cut by characters, never inside a surrogate pair.
  const cut = Array.from(value.replace(/\u0000/g, "").trim()).slice(0, max).join("").trim();
  return cut.length > 0 ? cut : null;
}

function fieldsOf(vevent: ICAL.Component) {
  return {
    title: cleanText(vevent.getFirstPropertyValue("summary"), IMPORTED_TITLE_MAX) ?? NO_TITLE,
    description: cleanText(vevent.getFirstPropertyValue("description"), IMPORTED_DESCRIPTION_MAX),
    location: cleanText(vevent.getFirstPropertyValue("location"), IMPORTED_LOCATION_MAX),
  };
}

function recurrenceKey(t: ICAL.Time, tzid: string | null, ctx: Context): string {
  return t.isDate ? dateKey(t) : new Date(toUtcMs(t, tzid, ctx)).toISOString();
}

/** The feed's way to say an event is off. TENTATIVE and CONFIRMED events stay. */
function isCancelled(vevent: ICAL.Component): boolean {
  const status = vevent.getFirstPropertyValue("status");
  return typeof status === "string" && status.trim().toUpperCase() === "CANCELLED";
}

function uidOf(vevent: ICAL.Component): string | null {
  const uid = vevent.getFirstPropertyValue("uid");
  return typeof uid === "string" && uid.trim().length > 0 ? uid.trim() : null;
}

function rootOf(text: string): ICAL.Component | null {
  const body = text.replace(/^\uFEFF/, "").trimStart();
  if (!/^BEGIN:VCALENDAR/i.test(body)) return null;
  try {
    let jcal = ICAL.parse(body);
    // Several top-level components come back as a list; the first calendar is the feed.
    if (Array.isArray(jcal) && Array.isArray(jcal[0])) jcal = jcal[0];
    const root = new ICAL.Component(jcal as unknown[]);
    return root.name === "vcalendar" ? root : null;
  } catch {
    return null;
  }
}

type ParseOptions = { now: Date; fallbackTimeZone: string };

const PARSE_SCRIPT = new vm.Script("parse()");

/**
 * Reads a feed within PARSE_LIMIT_MS. For a rule that never matches (February 30) ical.js loops
 * inside a single `next()`, where no counter of ours runs, so the limit is the one Node puts on a
 * vm script: it also stops the code the script calls. The script only calls readFeed; no text
 * from the feed is ever run.
 */
export function parseFeed(text: string, options: ParseOptions): ParseFeedResult {
  try {
    return PARSE_SCRIPT.runInNewContext({ parse: () => readFeed(text, options) }, { timeout: PARSE_LIMIT_MS });
  } catch (error) {
    if ((error as { code?: unknown } | null)?.code === "ERR_SCRIPT_EXECUTION_TIMEOUT") return { ok: false, error: "timeout" };
    throw error;
  }
}

function readFeed(text: string, options: ParseOptions): ParseFeedResult {
  const root = rootOf(text);
  if (!root) return { ok: false, error: "not_a_calendar" };

  const fallbackZone = isTimeZone(options.fallbackTimeZone) ? options.fallbackTimeZone : "UTC";
  const named = root.getFirstPropertyValue("x-wr-timezone");
  const ctx: Context = {
    vtimezones: new Map(),
    zones: new Map(),
    floatingZone: typeof named === "string" && ianaName(named.trim()) ? (ianaName(named.trim()) as string) : fallbackZone,
    fallbackZone,
    warned: false,
    steps: 0,
  };
  for (const vtz of root.getAllSubcomponents("vtimezone")) {
    try {
      const tzid = vtz.getFirstPropertyValue("tzid");
      if (typeof tzid === "string") ctx.vtimezones.set(tzid, new ICAL.Timezone({ component: vtz, tzid }));
    } catch {
      // A broken VTIMEZONE is ignored; its events fall back like an unknown TZID.
    }
  }

  const windowStart = options.now.getTime() - WINDOW_PAST_DAYS * DAY_MS;
  const windowEnd = options.now.getTime() + WINDOW_FUTURE_DAYS * DAY_MS;
  const rows = new Map<string, ImportedEventInput>();
  let skipped = 0;

  const add = (uid: string, recurrenceId: string, span: Span, vevent: ICAL.Component): boolean => {
    if (!(span.endMs > windowStart && span.startMs < windowEnd)) return true;
    const key = `${uid}\n${recurrenceId}`;
    if (rows.has(key)) return false;
    rows.set(key, {
      uid,
      recurrenceId,
      ...fieldsOf(vevent),
      startTime: new Date(span.startMs).toISOString(),
      endTime: new Date(span.endMs).toISOString(),
      isAllDay: span.isAllDay,
    });
    if (rows.size > MAX_EVENTS_PER_FEED) throw new TooManyEvents();
    return true;
  };

  // Group by UID: the master (no RECURRENCE-ID) and its overrides.
  const groups = new Map<string, { masters: ICAL.Component[]; overrides: ICAL.Component[] }>();
  for (const vevent of root.getAllSubcomponents("vevent")) {
    const uid = uidOf(vevent);
    if (!uid || uid.length > IMPORTED_UID_MAX) {
      skipped += 1;
      continue;
    }
    const group = groups.get(uid) ?? { masters: [], overrides: [] };
    (vevent.hasProperty("recurrence-id") ? group.overrides : group.masters).push(vevent);
    groups.set(uid, group);
  }

  try {
    for (const [uid, group] of groups) {
      // A cancelled master takes its whole series with it, moved dates included.
      if (group.masters[0] && isCancelled(group.masters[0])) continue;
      ctx.warned = false;
      // Overrides by the key of the date they replace.
      const overrides = new Map<string, ICAL.Component>();
      for (const vevent of group.overrides) {
        try {
          const rid = propertyTime(vevent, "recurrence-id");
          const master = group.masters[0];
          const masterTzid = master ? (propertyTime(master, "dtstart")?.tzid ?? null) : null;
          if (!rid) throw new Error("bad recurrence id");
          overrides.set(recurrenceKey(rid.time, rid.tzid ?? masterTzid, ctx), vevent);
        } catch {
          skipped += 1;
        }
      }

      const [master, ...duplicates] = group.masters;
      skipped += duplicates.length;
      if (master) {
        try {
          skipped += expandMaster(uid, master, overrides, ctx, add, windowStart, windowEnd);
        } catch (error) {
          if (refusesFeed(error)) throw error;
          skipped += 1;
        }
      }
      // Overrides with no generated date to replace (no master, or a date outside the rule).
      for (const [recurrenceId, vevent] of overrides) {
        if (isCancelled(vevent)) continue;
        try {
          const span = spanOf(vevent, ctx);
          if (!span || !add(uid, recurrenceId, span, vevent)) skipped += 1;
        } catch (error) {
          if (refusesFeed(error)) throw error;
          skipped += 1;
        }
      }
      if (ctx.warned) skipped += 1;
    }
  } catch (error) {
    if (error instanceof TooManyEvents) return { ok: false, error: "too_many_events" };
    if (error instanceof TooMuchWork) return { ok: false, error: "timeout" };
    throw error;
  }

  const events = [...rows.values()].sort(
    (x, y) =>
      x.startTime.localeCompare(y.startTime) || x.uid.localeCompare(y.uid) || x.recurrenceId.localeCompare(y.recurrenceId),
  );
  return { ok: true, events, skipped };
}

/**
 * Adds a master's rows: itself, or every date of its rule in the window, with EXDATEs left out
 * and overrides put in place (each used override is removed from `overrides`). Returns how many
 * rows it skipped.
 */
function expandMaster(
  uid: string,
  master: ICAL.Component,
  overrides: Map<string, ICAL.Component>,
  ctx: Context,
  add: (uid: string, recurrenceId: string, span: Span, vevent: ICAL.Component) => boolean,
  windowStart: number,
  windowEnd: number,
): number {
  const base = spanOf(master, ctx);
  const start = propertyTime(master, "dtstart");
  if (!base || !start) return 1;

  const rule = master.getFirstPropertyValue("rrule");
  const rdates = master
    .getAllProperties("rdate")
    .flatMap((p) => p.getValues())
    .filter((v): v is ICAL.Time => v instanceof ICAL.Time);
  if (!(rule instanceof ICAL.Recur) && rdates.length === 0) {
    return add(uid, "", base, master) ? 0 : 1;
  }

  const length = base.endMs - base.startMs;
  const excluded = new Set<string>();
  for (const prop of master.getAllProperties("exdate")) {
    const tzid = prop.getParameter("tzid");
    for (const value of prop.getValues()) {
      if (!(value instanceof ICAL.Time)) continue;
      excluded.add(value.isDate ? dateKey(value) : recurrenceKey(value, typeof tzid === "string" ? tzid : start.tzid, ctx));
    }
  }

  // Days an override may name, with a day either side: its key is in UTC, a date here is not.
  const overrideDays = new Set<number>();
  for (const key of overrides.keys()) {
    const day = Date.parse(key.slice(0, 10));
    for (const near of [day - DAY_MS, day, day + DAY_MS]) overrideDays.add(near);
  }
  // Converting a date to UTC is the slow part, so a date that cannot reach the window is dropped
  // on its wall-clock date alone.
  const clearlyPast = (t: ICAL.Time): boolean => {
    const day = dateMs(t);
    return day + length + PAST_MARGIN_MS <= windowStart && !overrideDays.has(day);
  };

  let skipped = 0;
  const seen = new Set<string>();
  const occurrence = (t: ICAL.Time): "stop" | void => {
    if (clearlyPast(t)) return;
    const startMs = toUtcMs(t, start.tzid, ctx);
    if (startMs >= windowEnd) return "stop";
    const key = recurrenceKey(t, start.tzid, ctx);
    if (seen.has(key)) return;
    seen.add(key);
    if (excluded.has(key) || (!t.isDate && excluded.has(dateKey(t)))) return;
    // Some feeds name only the date of a timed occurrence (as EXDATE above).
    const overrideKey = !overrides.has(key) && !t.isDate ? dateKey(t) : key;
    const override = overrides.get(overrideKey);
    if (override) {
      overrides.delete(overrideKey);
      if (isCancelled(override)) return;
      const span = spanOf(override, ctx);
      if (!span || !add(uid, key, span, override)) skipped += 1;
      return;
    }
    if (!add(uid, key, { startMs, endMs: startMs + length, isAllDay: base.isAllDay }, master)) skipped += 1;
  };

  if (rule instanceof ICAL.Recur) {
    const recur = rule.clone();
    // An UNTIL in UTC is compared with DTSTART's wall clock by ical.js, so it is moved onto the
    // same wall clock first (else a zone east of UTC loses its last date).
    if (recur.until && !recur.until.isDate && isUtc(recur.until) && !start.time.isDate && !isUtc(start.time)) {
      recur.until = toWallClock(toUtcMs(recur.until, null, ctx), start.tzid, ctx);
    }
    const iterator = recur.iterator(start.time);
    let steps = 0;
    for (let next = iterator.next(); next; next = iterator.next()) {
      steps += 1;
      ctx.steps += 1;
      if (ctx.steps > MAX_FEED_ITERATIONS) throw new TooMuchWork();
      if (steps > MAX_ITERATIONS || occurrence(next) === "stop") break;
    }
  } else {
    occurrence(start.time);
  }
  for (const rdate of rdates) occurrence(rdate);
  return skipped;
}
