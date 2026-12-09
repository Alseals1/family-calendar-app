import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import type { CalendarEvent } from "@/lib/events/schema";

const CLOCK = "h:mm a";

/**
 * Splits today's events at the now line, keeping their order: an event has started when it is all
 * day, began on an earlier day, or its start is at or before `now`. An event that starts exactly now
 * is above the line.
 */
export function splitAtNow(
  events: CalendarEvent[],
  now: Date,
): { started: CalendarEvent[]; upcoming: CalendarEvent[] } {
  const started: CalendarEvent[] = [];
  const upcoming: CalendarEvent[] = [];
  for (const event of events) {
    (event.is_all_day || Date.parse(event.start_time) <= now.getTime() ? started : upcoming).push(event);
  }
  return { started, upcoming };
}

/** The time on the now line, in the viewer's zone ("12:05 PM"). */
export function nowTime(now: Date, timeZone: string): string {
  return format(new TZDate(now.getTime(), timeZone), CLOCK);
}
