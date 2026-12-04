import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import type { DateKey } from "@/lib/dates/all-day";
import type { WeekStartsOn } from "@/lib/dates/ranges";
import type { MonthKey } from "./month-grid";

// en-US labels for the month grid. Dates are formatted as UTC days, so no time zone can shift them.

const MONTH_FORMAT = "MMMM yyyy";
const DAY_FORMAT = "EEEE, MMMM d, yyyy";
const WEEKDAY_FORMAT = "EEE";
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

export function dayNumber(date: DateKey): number {
  return Number(date.slice(8, 10));
}

/** The seven weekday headers, starting from the week start. */
export function weekdayLabels(weekStartsOn: WeekStartsOn): string[] {
  return Array.from({ length: 7 }, (_, i) => {
    const day = utcDay(SUNDAY);
    day.setDate(day.getDate() + ((weekStartsOn + i) % 7));
    return format(day, WEEKDAY_FORMAT);
  });
}
