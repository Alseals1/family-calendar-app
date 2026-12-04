import type { MonthKey } from "@/lib/calendar/month-grid";
import { addDays, weekStart } from "@/lib/calendar/week";
import type { DateKey } from "@/lib/dates/all-day";
import { AGENDA_DAYS, HOME_UPCOMING_DAYS, type DateRange, type WeekStartsOn } from "@/lib/dates/ranges";

/**
 * Days added on each side of the month. A month grid reaches at most 6 days into the months around
 * it, and a time zone moves a local day by at most 14 hours, so 8 days holds every event any
 * viewer's grid can show.
 */
export const GRID_PAD_DAYS = 8;

const DAY_MS = 86_400_000;

function monthStart(year: number, monthIndex: number): number {
  // Date.UTC normalizes a month index outside 0-11 into the neighbouring year.
  return Date.UTC(year, monthIndex, 1);
}

/**
 * The UTC range of events the calendar loads. For a month, that month padded by `GRID_PAD_DAYS`.
 * With no month, the previous, current and next UTC months (padded), so the viewer's own current
 * month is covered even when their local day is on the other side of a month boundary.
 */
export function monthLoadRange(month: MonthKey | null, now: Date = new Date()): DateRange {
  const [year, m] = month ? month.split("-").map(Number) : [now.getUTCFullYear(), now.getUTCMonth() + 1];
  const first = month ? m - 1 : m - 2;
  const last = month ? m : m + 1;
  return {
    start: new Date(monthStart(year, first) - GRID_PAD_DAYS * DAY_MS),
    end: new Date(monthStart(year, last) + GRID_PAD_DAYS * DAY_MS),
  };
}

/** Days added on each side of a week or agenda: a time zone moves a local day by at most 14 hours. */
export const VIEW_PAD_DAYS = 1;

const utcDateKey = (now: Date): DateKey => now.toISOString().slice(0, 10);
const dayStart = (date: DateKey) => new Date(`${date}T00:00:00.000Z`);

/**
 * The UTC range of events a week loads: the week of `date` plus a day on each side. With no date,
 * the weeks of every local "today" (the day before, of and after UTC today), plus a day on each side.
 */
export function weekLoadRange(date: DateKey | null, weekStartsOn: WeekStartsOn, now: Date = new Date()): DateRange {
  const utcToday = utcDateKey(now);
  const [first, last] = date ? [date, date] : [addDays(utcToday, -1), addDays(utcToday, 1)];
  return {
    start: dayStart(addDays(weekStart(first, weekStartsOn), -VIEW_PAD_DAYS)),
    end: dayStart(addDays(weekStart(last, weekStartsOn), 7 + VIEW_PAD_DAYS)),
  };
}

/**
 * The UTC range for `days` days from `date`, plus a day on each side. With no date, from the day
 * before to the day after UTC today, so every viewer's local today is covered.
 */
function forwardLoadRange(date: DateKey | null, days: number, now: Date): DateRange {
  const utcToday = utcDateKey(now);
  const [first, last] = date ? [date, date] : [addDays(utcToday, -1), addDays(utcToday, 1)];
  return {
    start: dayStart(addDays(first, -VIEW_PAD_DAYS)),
    end: dayStart(addDays(last, days + VIEW_PAD_DAYS)),
  };
}

/** The UTC range of events the agenda loads: `AGENDA_DAYS` days from `date`, padded. */
export function agendaLoadRange(date: DateKey | null, now: Date = new Date()): DateRange {
  return forwardLoadRange(date, AGENDA_DAYS, now);
}

/** The UTC range of events Home loads: every viewer's local today and the days after it, padded. */
export function homeLoadRange(now: Date = new Date()): DateRange {
  return forwardLoadRange(null, 1 + HOME_UPCOMING_DAYS, now);
}
