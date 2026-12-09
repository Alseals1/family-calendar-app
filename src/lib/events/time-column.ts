import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { EVENT_COPY, HOME_COPY } from "@/lib/copy";
import type { DateKey } from "@/lib/dates/all-day";
import { eventDays } from "@/lib/dates/ranges";
import type { CalendarEvent } from "./schema";

const CLOCK = "h:mm a";
const MINUTES_PER_HOUR = 60;
const MINUTES_PER_DAY = 1440;

/** "45m", "1h", "1h 30m", "1d 2h": whole minutes as days, hours and minutes, leaving out zero parts. */
export function formatDuration(minutes: number): string {
  const days = Math.floor(minutes / MINUTES_PER_DAY);
  const hours = Math.floor((minutes % MINUTES_PER_DAY) / MINUTES_PER_HOUR);
  const rest = minutes % MINUTES_PER_HOUR;
  return [days && `${days}d`, hours && `${hours}h`, rest && `${rest}m`].filter(Boolean).join(" ");
}

/**
 * The time column of a Home row on `day` (DESIGN.md, Event row): the start time over the duration.
 * All-day events, and a timed event on a day in the middle of its span, say "All day". On the last
 * day of a span it says when the event ends. The whole duration is on the first day.
 */
export function timeColumn(
  event: CalendarEvent,
  day: DateKey,
  timeZone: string,
): { start: string; duration: string | null } {
  if (event.is_all_day) return { start: EVENT_COPY.allDay, duration: null };
  const start = Date.parse(event.start_time);
  const end = Date.parse(event.end_time);
  const days = eventDays(event, timeZone);
  if (day !== days[0]) {
    return day === days[days.length - 1]
      ? { start: HOME_COPY.until(format(new TZDate(end, timeZone), CLOCK)), duration: null }
      : { start: EVENT_COPY.allDay, duration: null };
  }
  const minutes = Math.round((end - start) / 60_000);
  return { start: format(new TZDate(start, timeZone), CLOCK), duration: minutes > 0 ? formatDuration(minutes) : null };
}
