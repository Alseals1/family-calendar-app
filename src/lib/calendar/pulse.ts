import { NEUTRAL_EVENT_COLOR } from "@/lib/colors/palette";
import { HOME_COPY } from "@/lib/copy";
import type { CalendarEvent } from "@/lib/events/schema";

/** The column for Family events assigned to no one. Not a member id, which is a uuid. */
export const FAMILY_COLUMN_ID = "family";

export type PulseColumn = { id: string; name: string; color: string; count: number };

/** Does the event belong to this column: assigned to the member, or to no one for Family? */
export function inPulseColumn(event: CalendarEvent, columnId: string): boolean {
  return columnId === FAMILY_COLUMN_ID
    ? event.assignedMemberIds.length === 0
    : event.assignedMemberIds.includes(columnId);
}

/**
 * The Family Pulse bar (DESIGN.md): one column per member, in the order given, then Family. Each
 * counts the events passed in that still happen, so the caller must pass only what the viewer may
 * see: a hidden event must never be counted. An event for two people counts for both.
 */
export function pulseColumns(
  events: CalendarEvent[],
  members: { id: string; name: string; color: string }[],
): PulseColumn[] {
  const happening = events.filter((event) => !event.isCancelled);
  return [
    ...members.map(({ id, name, color }) => ({ id, name, color })),
    { id: FAMILY_COLUMN_ID, name: HOME_COPY.pulseFamily, color: NEUTRAL_EVENT_COLOR },
  ].map((column) => ({ ...column, count: happening.filter((event) => inPulseColumn(event, column.id)).length }));
}
