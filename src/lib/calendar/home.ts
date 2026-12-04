import type { DateKey } from "@/lib/dates/all-day";
import { HOME_UPCOMING_DAYS } from "@/lib/dates/ranges";
import type { CalendarEvent } from "@/lib/events/schema";
import { eventsOnDay } from "./month-layout";
import { addDays, rangeDays } from "./week";

// Defined with the visible ranges in `dates/ranges.ts`, which this file would otherwise form a cycle with.
export { HOME_UPCOMING_DAYS };

/**
 * The Home screen's schedule: today's events, and the `HOME_UPCOMING_DAYS` days after today that
 * have events, in date order. Each day's events are in `eventsOnDay` order, and a multi-day event
 * is on each day it covers.
 */
export function homeSchedule(
  events: CalendarEvent[],
  today: DateKey,
  timeZone: string,
): { today: CalendarEvent[]; upcoming: { date: DateKey; events: CalendarEvent[] }[] } {
  return {
    today: eventsOnDay(events, today, timeZone),
    upcoming: rangeDays(addDays(today, 1), HOME_UPCOMING_DAYS)
      .map((date) => ({ date, events: eventsOnDay(events, date, timeZone) }))
      .filter((day) => day.events.length > 0),
  };
}
