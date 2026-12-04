import type { MonthKey } from "@/lib/calendar/month-grid";
import type { DateRange } from "@/lib/dates/ranges";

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
