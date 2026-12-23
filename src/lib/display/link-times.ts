import { TZDate } from "@date-fns/tz";
import { format, isSameDay } from "date-fns";

// en-US text for the display link list in Settings, in the viewer's zone.

const DATE = "MMM d";
const CLOCK = "h:mm a";

function zoned(iso: string, timeZone: string): TZDate {
  return new TZDate(Date.parse(iso), timeZone);
}

export function formatCreated(iso: string, timeZone: string): string {
  return format(zoned(iso, timeZone), DATE);
}

/** The time for a visit today, the date for an earlier one. */
export function formatLastSeen(iso: string, now: Date, timeZone: string): string {
  const seen = zoned(iso, timeZone);
  return format(seen, isSameDay(seen, new TZDate(now.getTime(), timeZone)) ? CLOCK : DATE);
}
