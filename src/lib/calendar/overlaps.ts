import type { DateKey } from "@/lib/dates/all-day";
import { localDateTimeToUtc } from "@/lib/dates/zoned";
import type { CalendarEvent } from "@/lib/events/schema";
import type { FilterMember } from "@/lib/events/scope-filter";
import { addDays } from "./week";

/** Two events the viewer can see that overlap in time and share a person (D-25). */
export type Overlap = {
  /** The two event keys, sorted and joined with "|": stable across renders, so a dismissal can name it. */
  key: string;
  /** The event that starts first (ties by key). */
  first: CalendarEvent;
  second: CalendarEvent;
  /** The shared interval, as ISO instants. */
  start: string;
  end: string;
  /** The people both events are for, in the order of the members list. */
  memberIds: string[];
};

/**
 * Who an event is for: its assigned members. A personal event with nobody assigned is its creator's
 * (CAL-6 colors it that way); one assigned to a child is that child's, so two events by one adult for
 * two different children never flag each other (D-25). A family event with no assignee is nobody's.
 */
export function eventPeople(event: CalendarEvent, members: FilterMember[]): string[] {
  const people = new Set(event.assignedMemberIds);
  if (people.size === 0 && event.calendar_type === "personal") {
    const creator = members.find((m) => m.user_id === event.created_by);
    if (creator) people.add(creator.id);
  }
  return [...people];
}

type Timed = { event: CalendarEvent; start: number; end: number; people: Set<string> };

/**
 * The overlaps among `events`, which the caller has already limited to what the viewer may see
 * (row level security, then the view's scope and filter): this only looks at those rows and never
 * reaches for another. Cancelled occurrences and all-day events are skipped (owner answer, 2026-12-16).
 * Times are half-open, so back-to-back events do not overlap. A pair is listed when its shared
 * interval touches one of `days`, the days the view shows, in `timeZone`.
 */
export function findOverlaps(
  events: CalendarEvent[],
  members: FilterMember[],
  days: DateKey[],
  timeZone: string,
): Overlap[] {
  if (days.length === 0) return [];
  const windowStart = Date.parse(localDateTimeToUtc(days[0], "00:00", timeZone));
  const windowEnd = Date.parse(localDateTimeToUtc(addDays(days[days.length - 1], 1), "00:00", timeZone));
  const order = new Map(members.map((m, index) => [m.id, index]));

  const timed: Timed[] = events
    .filter((event) => !event.isCancelled && !event.is_all_day)
    .map((event) => ({
      event,
      start: Date.parse(event.start_time),
      end: Date.parse(event.end_time),
      people: new Set(eventPeople(event, members)),
    }))
    .filter((item) => item.people.size > 0 && item.end > item.start)
    .sort((a, b) => a.start - b.start || a.event.key.localeCompare(b.event.key));

  const found: Overlap[] = [];
  for (let i = 0; i < timed.length; i++) {
    const a = timed[i];
    // Sorted by start, so once one starts at or after a's end, none after it can overlap a.
    for (let j = i + 1; j < timed.length && timed[j].start < a.end; j++) {
      const b = timed[j];
      const start = Math.max(a.start, b.start);
      const end = Math.min(a.end, b.end);
      if (end <= windowStart || start >= windowEnd) continue;
      const shared = [...a.people].filter((id) => b.people.has(id));
      if (shared.length === 0) continue;
      found.push({
        key: [a.event.key, b.event.key].sort().join("|"),
        first: a.event,
        second: b.event,
        start: new Date(start).toISOString(),
        end: new Date(end).toISOString(),
        memberIds: shared.sort((x, y) => (order.get(x) ?? Infinity) - (order.get(y) ?? Infinity)),
      });
    }
  }
  return found.sort((a, b) => Date.parse(a.start) - Date.parse(b.start) || a.key.localeCompare(b.key));
}

/** The one overlap a collapsed notice shows: the first that has not ended by `now`, else the first. */
export function previewOverlap(overlaps: Overlap[], now: Date): Overlap | undefined {
  return overlaps.find((overlap) => Date.parse(overlap.end) > now.getTime()) ?? overlaps[0];
}
