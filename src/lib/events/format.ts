import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { EVENT_COPY, FEED_COPY, REPEAT_COPY } from "@/lib/copy";
import { fromAllDayRange } from "@/lib/dates/all-day";
import { eventDays } from "@/lib/dates/ranges";
import { isOwnPrivateMark } from "./privacy-mark";
import type { CalendarEvent } from "./schema";

// en-US text for an event's time. Timed events are shown in the viewer's zone; all-day events
// by their stored dates, in UTC, so they never shift a day (D-08).

const DAY = "EEE, MMM d";
const DAY_YEAR = "EEE, MMM d, yyyy";
const CLOCK = "h:mm a";
const SEPARATOR = " · ";
const RANGE_DASH = " – ";

function utcDay(dateKey: string): TZDate {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new TZDate(year, month - 1, day, "UTC");
}

function zoned(iso: string, timeZone: string): TZDate {
  return new TZDate(Date.parse(iso), timeZone);
}

/** The full "when" line for the details view. */
export function formatEventWhen(event: CalendarEvent, timeZone: string): string {
  if (event.is_all_day) {
    const { startDate, endDate } = fromAllDayRange(event.start_time, event.end_time);
    const when =
      startDate === endDate
        ? format(utcDay(startDate), DAY_YEAR)
        : `${format(utcDay(startDate), DAY)}${RANGE_DASH}${format(utcDay(endDate), DAY_YEAR)}`;
    return `${when}${SEPARATOR}${EVENT_COPY.allDay}`;
  }
  const start = zoned(event.start_time, timeZone);
  const end = zoned(event.end_time, timeZone);
  if (format(start, "yyyy-MM-dd") === format(end, "yyyy-MM-dd")) {
    return `${format(start, DAY_YEAR)}${SEPARATOR}${format(start, CLOCK)}${RANGE_DASH}${format(end, CLOCK)}`;
  }
  return `${format(start, DAY)}, ${format(start, CLOCK)}${RANGE_DASH}${format(end, DAY)}, ${format(end, CLOCK)}`;
}

/** A short line for a list row: the start day, and the start time or "All day". */
export function formatEventTime(event: CalendarEvent, timeZone: string): string {
  if (event.is_all_day) {
    const { startDate } = fromAllDayRange(event.start_time, event.end_time);
    return `${format(utcDay(startDate), DAY)}${SEPARATOR}${EVENT_COPY.allDay}`;
  }
  const start = zoned(event.start_time, timeZone);
  return `${format(start, DAY)}${SEPARATOR}${format(start, CLOCK)}`;
}

/** The time line of a row on a day: "All day", "h:mm a – h:mm a" within a day, or the full span across days. */
export function formatDayTime(event: CalendarEvent, timeZone: string): string {
  if (event.is_all_day) return EVENT_COPY.allDay;
  // `eventDays` counts an end at exactly local midnight as the same day, as the grid does.
  if (eventDays(event, timeZone).length > 1) return formatEventWhen(event, timeZone);
  const start = zoned(event.start_time, timeZone);
  const end = zoned(event.end_time, timeZone);
  return `${format(start, CLOCK)}${RANGE_DASH}${format(end, CLOCK)}`;
}

/**
 * The "when" line of an overlap warning (T22): the day and clock range of the shared interval, in
 * the viewer's zone. An interval that crosses midnight names both days.
 */
export function formatOverlapWhen(start: string, end: string, timeZone: string): string {
  const from = zoned(start, timeZone);
  const to = zoned(end, timeZone);
  if (format(from, "yyyy-MM-dd") === format(to, "yyyy-MM-dd")) {
    return `${format(from, DAY)}${SEPARATOR}${format(from, CLOCK)}${RANGE_DASH}${format(to, CLOCK)}`;
  }
  return `${format(from, DAY)}, ${format(from, CLOCK)}${RANGE_DASH}${format(to, DAY)}, ${format(to, CLOCK)}`;
}

/**
 * The parts of an event's accessible name after its title and time: cancelled and how it repeats
 * (T21), and whether it is the viewer's own private event (D-28, see `isOwnPrivateMark`), and an imported event's source (T23).
 */
export function eventLabelParts(event: CalendarEvent): {
  cancelled: boolean;
  repeats?: string;
  private: boolean;
  imported?: string;
} {
  return {
    cancelled: event.isCancelled,
    repeats: event.repeat ? REPEAT_COPY.repeatsLabel[event.repeat.rule] : undefined,
    private: isOwnPrivateMark(event),
    // T23 (#78): an imported event's name ends with where it comes from (spec criterion 4).
    imported: event.feedId && event.feedName ? FEED_COPY.importedFromLabel(event.feedName) : undefined,
  };
}
