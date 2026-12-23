import type { CalendarEvent } from "@/lib/events/schema";

/**
 * Today's events around the now line, each group in the order given. An event is over when its end
 * has come; one that is running is still upcoming. All-day events are for the whole day, so they are
 * never over, and their stored times (midnight UTC, D-08) are not compared with the clock.
 */
export function splitAtNow(
  events: CalendarEvent[],
  now: Date,
): { allDay: CalendarEvent[]; past: CalendarEvent[]; upcoming: CalendarEvent[] } {
  const timed = events.filter((event) => !event.is_all_day);
  const isOver = (event: CalendarEvent) => Date.parse(event.end_time) <= now.getTime();
  return {
    allDay: events.filter((event) => event.is_all_day),
    past: timed.filter(isOver),
    upcoming: timed.filter((event) => !isOver(event)),
  };
}
