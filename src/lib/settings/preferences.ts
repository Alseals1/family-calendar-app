import { DEFAULT_WEEK_STARTS_ON } from "@/lib/calendar/month-grid";
import { parseView } from "@/lib/calendar/view";
import type { CalendarView, WeekStartsOn } from "@/lib/dates/ranges";

/** Monday for 1, otherwise the default (Sunday): a stored value is never trusted blindly. */
export function toWeekStartsOn(value: unknown): WeekStartsOn {
  return value === 1 ? 1 : DEFAULT_WEEK_STARTS_ON;
}

/** A known view, otherwise Month. */
export function toCalendarView(value: unknown): CalendarView {
  return parseView(typeof value === "string" ? value : null) ?? "month";
}
