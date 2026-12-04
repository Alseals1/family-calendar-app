import type { DateKey } from "@/lib/dates/all-day";
import { AGENDA_DAYS } from "@/lib/dates/ranges";
import type { CalendarEvent } from "@/lib/events/schema";
import { eventsOnDay } from "./month-layout";
import { rangeDays } from "./week";

// Defined with the visible ranges in `dates/ranges.ts`, which this file would otherwise form a cycle with.
export { AGENDA_DAYS };

/**
 * The agenda: the days from `start` for `AGENDA_DAYS` days that have events, in date order. Each
 * day's events are in `eventsOnDay` order, and a multi-day event is on each day it covers.
 */
export function agendaDays(
  events: CalendarEvent[],
  start: DateKey,
  timeZone: string,
): { date: DateKey; events: CalendarEvent[] }[] {
  return rangeDays(start, AGENDA_DAYS)
    .map((date) => ({ date, events: eventsOnDay(events, date, timeZone) }))
    .filter((day) => day.events.length > 0);
}
