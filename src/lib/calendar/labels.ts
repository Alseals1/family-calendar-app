import { TZDate } from "@date-fns/tz";
import { format, getISOWeek } from "date-fns";
import { CALENDAR_COPY } from "@/lib/copy";
import type { DateKey } from "@/lib/dates/all-day";
import type { WeekStartsOn } from "@/lib/dates/ranges";
import type { MonthKey } from "./month-grid";

// en-US labels for the month grid. Dates are formatted as UTC days, so no time zone can shift them.

const MONTH_FORMAT = "MMMM yyyy";
const DAY_FORMAT = "EEEE, MMMM d, yyyy";
const WEEKDAY_FORMAT = "EEE";
const SHORT_DAY_FORMAT = "MMM d";
const DAY_TAG_FORMAT = "EEE, MMM d";
const SHORT_DAY_YEAR_FORMAT = "MMM d, yyyy";
const RANGE_DASH = " – ";
const HOUR_FORMAT = "h a";
// A Sunday, to name the weekdays from.
const SUNDAY: DateKey = "2026-11-01";

function utcDay(date: DateKey): TZDate {
  const [year, month, day] = date.split("-").map(Number);
  return new TZDate(year, month - 1, day, "UTC");
}

export function monthLabel(month: MonthKey): string {
  return format(utcDay(`${month}-01`), MONTH_FORMAT);
}

export function dayLabel(date: DateKey): string {
  return format(utcDay(date), DAY_FORMAT);
}

/** "Thu, Dec 10": the Home date header and the day groups (drawn uppercase by CSS). */
export function dayTag(date: DateKey): string {
  return format(utcDay(date), DAY_TAG_FORMAT);
}

/** The ISO week of a day, "W50". The week belongs to the ISO year, so Jan 1 can be in W52 or W53. */
export function weekTag(date: DateKey): string {
  return `W${String(getISOWeek(utcDay(date))).padStart(2, "0")}`;
}

export function dayNumber(date: DateKey): number {
  return Number(date.slice(8, 10));
}

/**
 * The name of a week column header, which shows `weekday` and the day number. It starts with that
 * visible text, as WCAG 2.5.3 (label in name) asks, then says what the button does.
 */
export function weekHeaderLabel(date: DateKey, weekday: string): string {
  return `${weekday} ${dayNumber(date)}, ${CALENDAR_COPY.newEventOn(dayLabel(date))}`;
}

/** The seven weekday headers, starting from the week start. */
export function weekdayLabels(weekStartsOn: WeekStartsOn): string[] {
  return Array.from({ length: 7 }, (_, i) => {
    const day = utcDay(SUNDAY);
    day.setDate(day.getDate() + ((weekStartsOn + i) % 7));
    return format(day, WEEKDAY_FORMAT);
  });
}

/** "Nov 29 – Dec 5, 2026"; with the year on both sides when the range crosses a year. */
export function weekRangeLabel(first: DateKey, last: DateKey): string {
  const [from, to] = [utcDay(first), utcDay(last)];
  const sameYear = from.getFullYear() === to.getFullYear();
  return `${format(from, sameYear ? SHORT_DAY_FORMAT : SHORT_DAY_YEAR_FORMAT)}${RANGE_DASH}${format(to, SHORT_DAY_YEAR_FORMAT)}`;
}

/** "12 AM" ... "11 PM". */
export function hourLabel(hour: number): string {
  return format(new TZDate(2026, 0, 1, hour, 0, "UTC"), HOUR_FORMAT);
}
