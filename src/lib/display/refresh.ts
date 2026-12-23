import { localDateKey } from "@/lib/calendar/month-grid";
import { localDateTimeToUtc } from "@/lib/dates/zoned";
import { addDays } from "@/lib/events/recurrence";

// When the wall display asks for its events again. It runs for months, so it never asks often.

const SECOND = 1000;
const REFRESH_MS = 5 * 60 * SECOND;
/** Past midnight by a moment, so a clock that is a little early still lands on the new day. */
const AFTER_MIDNIGHT_MS = 2 * SECOND;
const FIRST_RETRY_MS = 30 * SECOND;

/** After a good answer: 5 minutes, or just after local midnight when that comes first. */
export function nextRefreshDelay(now: Date, timeZone: string): number {
  const midnight = localDateTimeToUtc(addDays(localDateKey(now, timeZone), 1), "00:00", timeZone);
  return Math.min(REFRESH_MS, Date.parse(midnight) - now.getTime() + AFTER_MIDNIGHT_MS);
}

/** After the nth failure in a row (from 1): 30 s, 60 s, 120 s, 240 s, then every 5 minutes. */
export function backoffDelay(failures: number): number {
  return Math.min(REFRESH_MS, FIRST_RETRY_MS * 2 ** (failures - 1));
}
