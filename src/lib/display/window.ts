import { localDateKey } from "@/lib/calendar/month-grid";
import { HOME_UPCOMING_DAYS, type DateRange } from "@/lib/dates/ranges";
import { localDateTimeToUtc } from "@/lib/dates/zoned";
import { addDays } from "@/lib/events/recurrence";

/** Today and the days after it that the wall display shows. The database allows no more. */
export const DISPLAY_DAYS = 1 + HOME_UPCOMING_DAYS;

const MIDNIGHT = "00:00";

/** From local midnight today for `DISPLAY_DAYS` local days, as UTC instants. */
export function displayWindow(now: Date, timeZone: string): DateRange {
  const today = localDateKey(now, timeZone);
  return {
    start: new Date(localDateTimeToUtc(today, MIDNIGHT, timeZone)),
    end: new Date(localDateTimeToUtc(addDays(today, DISPLAY_DAYS), MIDNIGHT, timeZone)),
  };
}
