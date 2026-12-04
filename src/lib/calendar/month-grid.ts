import type { DateKey } from "@/lib/dates/all-day";
import type { WeekStartsOn } from "@/lib/dates/ranges";
import { utcToLocalDateTime } from "@/lib/dates/zoned";

/** A month as `yyyy-MM`. */
export type MonthKey = string;

/** Sunday (en-US, like `format.ts`): only the fallback now. The week start is a preference in Settings (T17). */
export const DEFAULT_WEEK_STARTS_ON: WeekStartsOn = 0;

const MONTH_KEY = /^(\d{4})-(\d{2})$/;
const DAY_MS = 86_400_000;

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

function dateKey(ms: number): DateKey {
  return new Date(ms).toISOString().slice(0, 10);
}

/** The month a `?month=` value names, or `null` for a missing, repeated or invalid value. */
export function parseMonthKey(value: string | string[] | undefined): MonthKey | null {
  if (typeof value !== "string") return null;
  const match = MONTH_KEY.exec(value);
  if (!match) return null;
  const month = Number(match[2]);
  return month >= 1 && month <= 12 ? value : null;
}

/** The month `delta` months from `month`, across year boundaries. */
export function addMonths(month: MonthKey, delta: number): MonthKey {
  const [year, m] = month.split("-").map(Number);
  const index = year * 12 + (m - 1) + delta;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}`;
}

export function monthOf(date: DateKey): MonthKey {
  return date.slice(0, 7);
}

/** The day `now` falls on in `timeZone`. */
export function localDateKey(now: Date, timeZone: string): DateKey {
  return utcToLocalDateTime(now.toISOString(), timeZone).date;
}

/**
 * The weeks a month grid shows: whole weeks from the one holding the 1st to the one holding the last
 * day, starting on `weekStartsOn`. Pure `yyyy-MM-dd` arithmetic in UTC, so no time zone changes it.
 */
export function monthGrid(month: MonthKey, weekStartsOn: WeekStartsOn): DateKey[][] {
  const [year, m] = month.split("-").map(Number);
  const first = Date.UTC(year, m - 1, 1);
  const last = Date.UTC(year, m, 0);
  const lead = (new Date(first).getUTCDay() - weekStartsOn + 7) % 7;
  const trail = (weekStartsOn + 6 - new Date(last).getUTCDay() + 7) % 7;
  const start = first - lead * DAY_MS;
  const days = (last + trail * DAY_MS - start) / DAY_MS + 1;
  const weeks: DateKey[][] = [];
  for (let i = 0; i < days; i += 7) {
    weeks.push(Array.from({ length: 7 }, (_, d) => dateKey(start + (i + d) * DAY_MS)));
  }
  return weeks;
}

/**
 * The day the header "New event" button starts on: the selected day when it is in the shown month;
 * otherwise `undefined` (the usual default) in the current month, or the 1st of any other month.
 */
export function newEventDate({
  selected,
  today,
  month,
}: {
  selected: DateKey | null;
  today: DateKey;
  month: MonthKey;
}): DateKey | undefined {
  if (selected && monthOf(selected) === month) return selected;
  return monthOf(today) === month ? undefined : `${month}-01`;
}
