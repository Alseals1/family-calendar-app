import type { DateRange } from "@/lib/dates/ranges";

const DAY_MS = 86_400_000;
export const DAYS_BEFORE = 1;
export const DAYS_AFTER = 60;

/**
 * The range of events the temporary list loads: from a day ago (so an event that just began still
 * shows, in any time zone) to 60 days ahead. T13 replaces it with each view's own range.
 */
export function upcomingWindow(now: Date = new Date()): DateRange {
  return {
    start: new Date(now.getTime() - DAYS_BEFORE * DAY_MS),
    end: new Date(now.getTime() + DAYS_AFTER * DAY_MS),
  };
}
