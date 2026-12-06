import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { REPEAT_COPY } from "@/lib/copy";
import type { DateKey } from "@/lib/dates/all-day";
import type { DateRange } from "@/lib/dates/ranges";
import { localDateTimeToUtc, utcToLocalDateTime } from "@/lib/dates/zoned";
import type { CalendarEvent, RepeatRule } from "./schema";

// Recurring events (T21, #76; D-20, D-24, D-27). Pure date math on `yyyy-MM-dd` keys and UTC
// instants, never the process time zone. The SQL twin is in
// supabase/migrations/20261206190000_recurring_events.sql (is_series_date,
// first_series_date_on_or_after, shift_days); both are tested with the same vectors.

const DAY_MS = 86_400_000;
const LONGEST_OCCURRENCE_DAYS = 28;
const UNTIL_FORMAT = "MMMM d, yyyy";

function keyToMs(key: DateKey): number {
  return Date.parse(`${key}T00:00:00Z`);
}

function msToKey(ms: number): DateKey {
  return new Date(ms).toISOString().slice(0, 10);
}

export function addDays(key: DateKey, days: number): DateKey {
  return msToKey(keyToMs(key) + days * DAY_MS);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: DateKey, to: DateKey): number {
  return Math.round((keyToMs(to) - keyToMs(from)) / DAY_MS);
}

function dayOfMonth(key: DateKey): number {
  return Number(key.slice(8, 10));
}

/** Is `date` a date the rule produces? Monthly on a day a month lacks skips that month (D-27). `until` is inclusive. */
export function isSeriesDate(rule: RepeatRule, anchor: DateKey, until: DateKey | null, date: DateKey): boolean {
  if (date < anchor || (until !== null && date > until)) return false;
  return rule === "weekly" ? daysBetween(anchor, date) % 7 === 0 : dayOfMonth(date) === dayOfMonth(anchor);
}

/** The date in `year`/`month` (0-based month, may overflow) with the anchor's day, or null when the month lacks it. */
function monthlyDate(year: number, month: number, day: number): DateKey | null {
  const ms = Date.UTC(year, month, day);
  const d = new Date(ms);
  return d.getUTCDate() === day ? msToKey(ms) : null;
}

/** The first date on or after `from` that the rule produces, or null when there is none. */
export function firstSeriesDateOnOrAfter(
  rule: RepeatRule,
  anchor: DateKey,
  until: DateKey | null,
  from: DateKey,
): DateKey | null {
  const start = from > anchor ? from : anchor;
  let result: DateKey | null = null;
  if (rule === "weekly") {
    result = addDays(anchor, Math.ceil(daysBetween(anchor, start) / 7) * 7);
  } else {
    const s = new Date(keyToMs(start));
    const day = dayOfMonth(anchor);
    // A day 29..31 appears at least once in any 12 months; 48 is a safe bound.
    for (let i = 0; i <= 48 && result === null; i += 1) {
      const candidate = monthlyDate(s.getUTCFullYear(), s.getUTCMonth() + i, day);
      if (candidate !== null && candidate >= start) result = candidate;
    }
  }
  return result !== null && (until === null || result <= until) ? result : null;
}

/** Every date the rule produces from `from` to `to`, both inclusive. */
export function occurrenceDates(
  rule: RepeatRule,
  anchor: DateKey,
  until: DateKey | null,
  from: DateKey,
  to: DateKey,
): DateKey[] {
  const dates: DateKey[] = [];
  let next = firstSeriesDateOnOrAfter(rule, anchor, until, from);
  while (next !== null && next <= to) {
    dates.push(next);
    next = firstSeriesDateOnOrAfter(rule, anchor, until, addDays(next, 1));
  }
  return dates;
}

/** The series' anchor: the local date of its first start in its zone; the UTC date for all-day (D-08). */
export function seriesAnchor(startTime: string, isAllDay: boolean, timeZone: string): DateKey {
  return isAllDay ? msToKey(Date.parse(startTime)) : utcToLocalDateTime(startTime, timeZone).date;
}

/**
 * Moves an instant by whole days: on the wall clock in `timeZone` for timed events (17:00 stays
 * 17:00 across daylight saving time; a time inside a spring-forward gap becomes the hour after),
 * on the UTC calendar for all-day events.
 */
export function shiftDays(iso: string, days: number, timeZone: string, isAllDay: boolean): string {
  if (isAllDay) return new Date(Date.parse(iso) + days * DAY_MS).toISOString();
  const local = utcToLocalDateTime(iso, timeZone);
  return localDateTimeToUtc(addDays(local.date, days), local.time, timeZone);
}

/** The start and end of the master's occurrence on `date`. */
export function occurrenceTimes(master: CalendarEvent, date: DateKey): { start_time: string; end_time: string } {
  if (!master.repeat) throw new Error("Not a series master");
  const { timeZone } = master.repeat;
  const days = daysBetween(seriesAnchor(master.start_time, master.is_all_day, timeZone), date);
  return {
    start_time: shiftDays(master.start_time, days, timeZone, master.is_all_day),
    end_time: shiftDays(master.end_time, days, timeZone, master.is_all_day),
  };
}

export function occurrenceKey(seriesId: string, date: DateKey): string {
  return `${seriesId}:${date}`;
}

function overlaps(event: { start_time: string; end_time: string }, range: DateRange): boolean {
  return Date.parse(event.start_time) < range.end.getTime() && Date.parse(event.end_time) > range.start.getTime();
}

export type SeriesRows = {
  /** Events that do not repeat. */
  singles: CalendarEvent[];
  /** Series masters, with `repeat` set. */
  masters: CalendarEvent[];
  /** One-off changes and cancellations, with `seriesId` and `occurrenceDate` set. */
  overrides: CalendarEvent[];
};

/**
 * One flat list of what the range shows: single events, each master's generated occurrences
 * (except the dates an override replaces), and the overrides themselves. Earliest first, ties by key.
 */
export function expandOccurrences({ singles, masters, overrides }: SeriesRows, range: DateRange): CalendarEvent[] {
  const replaced = new Set(overrides.map((o) => occurrenceKey(o.seriesId ?? "", o.occurrenceDate ?? "")));
  // An occurrence lasts at most 28 days, and a local date is within a day of its UTC date.
  const from = addDays(msToKey(range.start.getTime()), -(LONGEST_OCCURRENCE_DAYS + 2));
  const to = addDays(msToKey(range.end.getTime()), 2);

  const generated = masters.flatMap((master) => {
    if (!master.repeat) return [];
    const { rule, until, timeZone } = master.repeat;
    const anchor = seriesAnchor(master.start_time, master.is_all_day, timeZone);
    return occurrenceDates(rule, anchor, until, from, to).flatMap((date) => {
      const key = occurrenceKey(master.id, date);
      if (replaced.has(key)) return [];
      const occurrence: CalendarEvent = {
        ...master,
        ...occurrenceTimes(master, date),
        key,
        seriesId: master.id,
        occurrenceDate: date,
        isCancelled: false,
      };
      return overlaps(occurrence, range) ? [occurrence] : [];
    });
  });

  const shownOverrides = overrides
    .filter((o) => overlaps(o, range))
    .map((o) => ({ ...o, key: occurrenceKey(o.seriesId ?? o.id, o.occurrenceDate ?? "") }));

  return [...singles, ...generated, ...shownOverrides].sort(
    (a, b) => Date.parse(a.start_time) - Date.parse(b.start_time) || a.key.localeCompare(b.key),
  );
}

/** "Repeats weekly on Tuesday until June 29, 2027", or null for a single event. */
export function repeatSummary(event: CalendarEvent): string | null {
  if (!event.repeat) return null;
  const date = event.occurrenceDate ?? seriesAnchor(event.start_time, event.is_all_day, event.repeat.timeZone);
  const day = new Date(keyToMs(date));
  const until = event.repeat.until
    ? format(new TZDate(keyToMs(event.repeat.until), "UTC"), UNTIL_FORMAT)
    : null;
  return REPEAT_COPY.summary(event.repeat.rule, day.getUTCDay(), day.getUTCDate(), until);
}
