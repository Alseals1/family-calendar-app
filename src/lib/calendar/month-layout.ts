import type { DateKey } from "@/lib/dates/all-day";
import { eventDays } from "@/lib/dates/ranges";
import type { CalendarEvent } from "@/lib/events/schema";
import { isLongSpan } from "./day-layout";

/** Most lanes of events a week row shows before "+N more": 3 from Tailwind `sm` up, 2 below. */
export const MONTH_MAX_LANES = { narrow: 2, wide: 3 } as const;
/** Tailwind's `sm` breakpoint. */
export const WIDE_MEDIA_QUERY = "(min-width: 40rem)";

/** One event's bar in one week row. `startCol` is 0-6 and `span` is how many columns it covers. */
export type WeekSegment = {
  event: CalendarEvent;
  startCol: number;
  span: number;
  lane: number;
  continuesBefore: boolean;
  continuesAfter: boolean;
};

type Placed = Omit<WeekSegment, "lane">;

function compare(a: Placed, b: Placed): number {
  return (
    a.startCol - b.startCol ||
    b.span - a.span ||
    Number(b.event.is_all_day) - Number(a.event.is_all_day) ||
    a.event.start_time.localeCompare(b.event.start_time) ||
    a.event.title.localeCompare(b.event.title) ||
    a.event.key.localeCompare(b.event.key)
  );
}

/**
 * Lays a week's events out as bars: one segment per event that touches the week, in the lowest lane
 * that is free across all the columns it covers. Days come from `eventDays`, so all-day events never
 * shift and timed events use `timeZone`.
 */
export function layoutWeek(week: DateKey[], events: CalendarEvent[], timeZone: string): WeekSegment[] {
  const placed: Placed[] = [];
  for (const event of events) {
    const days = eventDays(event, timeZone);
    const cols = week.flatMap((date, col) => (days.includes(date) ? [col] : []));
    if (cols.length === 0) continue;
    placed.push({
      event,
      startCol: cols[0],
      span: cols.length,
      continuesBefore: days[0] < week[0],
      continuesAfter: days[days.length - 1] > week[6],
    });
  }
  placed.sort(compare);

  const lanes: number[][] = []; // lanes[lane][col] is true (1) when taken
  return placed.map((segment) => {
    let lane = 0;
    const free = (l: number) =>
      Array.from({ length: segment.span }, (_, i) => segment.startCol + i).every((col) => !lanes[l]?.[col]);
    while (!free(lane)) lane += 1;
    lanes[lane] ??= [];
    for (let i = 0; i < segment.span; i += 1) lanes[lane][segment.startCol + i] = 1;
    return { ...segment, lane };
  });
}

/** For each of the 7 days, how many events are in lanes at or beyond `maxLanes` (the "+N more" count). */
export function hiddenCounts(segments: WeekSegment[], maxLanes: number): number[] {
  const counts = Array<number>(7).fill(0);
  for (const segment of segments) {
    if (segment.lane < maxLanes) continue;
    for (let col = segment.startCol; col < segment.startCol + segment.span; col += 1) counts[col] += 1;
  }
  return counts;
}

/** The events on a day: all-day and multi-day first, then timed events by start time. */
export function eventsOnDay(events: CalendarEvent[], date: DateKey, timeZone: string): CalendarEvent[] {
  const onDay = events
    .map((event) => ({ event, days: eventDays(event, timeZone) }))
    .filter(({ days }) => days.includes(date));
  const long = ({ event, days }: (typeof onDay)[number]) => isLongSpan(event, days);
  return onDay
    .sort(
      (a, b) =>
        Number(long(b)) - Number(long(a)) ||
        a.event.start_time.localeCompare(b.event.start_time) ||
        a.event.title.localeCompare(b.event.title) ||
        a.event.key.localeCompare(b.event.key),
    )
    .map(({ event }) => event);
}
