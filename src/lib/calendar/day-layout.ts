import type { DateKey } from "@/lib/dates/all-day";
import { eventDays } from "@/lib/dates/ranges";
import { utcToLocalDateTime } from "@/lib/dates/zoned";
import type { CalendarEvent } from "@/lib/events/schema";

/** A timed event is drawn at least this tall (and counts as this long when it overlaps another). */
export const MIN_EVENT_MINUTES = 30;
/** The time grid first scrolls to this hour, or to an earlier event's hour. */
export const GRID_SCROLL_HOUR = 7;
/** Height of one hour in the time grid. */
export const HOUR_HEIGHT = "calc(var(--spacing) * 12)";

const DAY_MINUTES = 1440;

/** One timed event in one day column. `column` is 0-based of `columns` side-by-side columns. */
export type TimedBlock = {
  event: CalendarEvent;
  startMinutes: number;
  endMinutes: number;
  column: number;
  columns: number;
};

/** True for an all-day event or one that covers more than one day: these go in the all-day strip. */
export function isLongSpan(event: Pick<CalendarEvent, "is_all_day">, days: DateKey[]): boolean {
  return event.is_all_day || days.length > 1;
}

export function isLongEvent(event: CalendarEvent, timeZone: string): boolean {
  return isLongSpan(event, eventDays(event, timeZone));
}

function minutesOf(time: string): number {
  const [hours, minutes] = time.split(":").map(Number);
  return hours * 60 + minutes;
}

type Placed = Omit<TimedBlock, "column" | "columns">;

function place(event: CalendarEvent, date: DateKey, timeZone: string): Placed | null {
  const days = eventDays(event, timeZone);
  if (event.is_all_day || days.length !== 1 || days[0] !== date) return null;
  const start = utcToLocalDateTime(event.start_time, timeZone);
  const end = utcToLocalDateTime(event.end_time, timeZone);
  const startMinutes = minutesOf(start.time);
  // An end on a later local date is midnight at the day's end. After a clock change an end can
  // read earlier than the start, so the minimum height also keeps the height positive.
  const endLocal = end.date > date ? DAY_MINUTES : minutesOf(end.time);
  return { event, startMinutes, endMinutes: Math.min(DAY_MINUTES, Math.max(endLocal, startMinutes + MIN_EVENT_MINUTES)) };
}

/**
 * The timed blocks for one day column, in start order. Events that overlap, directly or through a
 * chain of other events, form a cluster; each takes the first free column in it, and the cluster's
 * events share its width equally.
 */
export function layoutDay(events: CalendarEvent[], date: DateKey, timeZone: string): TimedBlock[] {
  const placed = events
    .flatMap((event) => place(event, date, timeZone) ?? [])
    .sort(
      (a, b) =>
        a.startMinutes - b.startMinutes ||
        b.endMinutes - a.endMinutes ||
        a.event.title.localeCompare(b.event.title) ||
        a.event.key.localeCompare(b.event.key),
    );

  const blocks: TimedBlock[] = [];
  let cluster: TimedBlock[] = [];
  let columnEnds: number[] = [];
  let clusterEnd = 0;
  const close = () => {
    for (const block of cluster) block.columns = columnEnds.length;
    cluster = [];
    columnEnds = [];
  };

  for (const item of placed) {
    if (cluster.length > 0 && item.startMinutes >= clusterEnd) close();
    let column = columnEnds.findIndex((end) => end <= item.startMinutes);
    if (column === -1) column = columnEnds.length;
    columnEnds[column] = item.endMinutes;
    clusterEnd = Math.max(clusterEnd, item.endMinutes);
    const block = { ...item, column, columns: 1 };
    cluster.push(block);
    blocks.push(block);
  }
  close();
  return blocks;
}

/** The hour the time grid scrolls to first: 7 AM, or the earliest event's hour when that is earlier. */
export function initialScrollHour(blocksPerDay: TimedBlock[][]): number {
  const earliest = Math.min(...blocksPerDay.flat().map((block) => block.startMinutes));
  return Math.min(GRID_SCROLL_HOUR, Math.floor(earliest / 60));
}
