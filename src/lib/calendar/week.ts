import type { DateKey } from "@/lib/dates/all-day";
import type { WeekStartsOn } from "@/lib/dates/ranges";

// Pure `yyyy-MM-dd` arithmetic in UTC, like `monthGrid`, so no time zone can move a day.

const DATE_KEY = /^(\d{4})-(\d{2})-(\d{2})$/;
const DAY_MS = 86_400_000;

function dateKey(ms: number): DateKey {
  return new Date(ms).toISOString().slice(0, 10);
}

function toMs(date: DateKey): number {
  const [year, month, day] = date.split("-").map(Number);
  return Date.UTC(year, month - 1, day);
}

/** The date a `?date=` value names, or `null` for a missing, repeated, malformed or not-real date. */
export function parseDateKeyParam(value: string | string[] | undefined): DateKey | null {
  if (typeof value !== "string") return null;
  const match = DATE_KEY.exec(value);
  if (!match) return null;
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const real = new Date(Date.UTC(year, month - 1, day));
  const ok = real.getUTCFullYear() === year && real.getUTCMonth() === month - 1 && real.getUTCDate() === day;
  return ok ? value : null;
}

/** The date `n` days from `date` (negative goes back), across month and year boundaries. */
export function addDays(date: DateKey, n: number): DateKey {
  return dateKey(toMs(date) + n * DAY_MS);
}

/** The first day of the week that holds `date`. */
export function weekStart(date: DateKey, weekStartsOn: WeekStartsOn): DateKey {
  const weekday = new Date(toMs(date)).getUTCDay();
  return addDays(date, -((weekday - weekStartsOn + 7) % 7));
}

/** `count` consecutive days from `start`. */
export function rangeDays(start: DateKey, count: number): DateKey[] {
  return Array.from({ length: count }, (_, i) => addDays(start, i));
}

/** The 7 days of the week that holds `date`. */
export function weekDays(date: DateKey, weekStartsOn: WeekStartsOn): DateKey[] {
  return rangeDays(weekStart(date, weekStartsOn), 7);
}

/**
 * The day the header "New event" button starts on in a week or agenda: the selected day when it is
 * shown; otherwise `undefined` (the usual default) when today is shown, or the first shown day.
 */
export function newEventDateInDays({
  selected,
  today,
  days,
}: {
  selected: DateKey | null;
  today: DateKey;
  days: DateKey[];
}): DateKey | undefined {
  if (selected && days.includes(selected)) return selected;
  return days.includes(today) ? undefined : days[0];
}
