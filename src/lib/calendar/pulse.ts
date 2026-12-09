import { NEUTRAL_EVENT_COLOR } from "@/lib/colors/palette";
import { HOME_COPY } from "@/lib/copy";
import type { DateKey } from "@/lib/dates/all-day";
import type { AssignableMember } from "@/lib/events/members";
import { applyScope, involvesMember } from "@/lib/events/scope-filter";
import type { CalendarEvent } from "@/lib/events/schema";
import { eventsOnDay } from "./month-layout";

/** The key of the last, gray column. Member columns use the member's id. */
export const FAMILY_PULSE_KEY = "family";

export type PulseColumn = { key: string; name: string; color: string; isYou: boolean; count: number };

/** An event on the family calendar with nobody assigned: drawn gray (CAL-6), counted under Family. */
export function isUnassignedFamily(event: CalendarEvent): boolean {
  return event.visibility === "family" && event.assignedMemberIds.length === 0;
}

/** Whether an event belongs to a Pulse column: the CAL-5 rule for a member, unassigned family for Family. */
export function involves(event: CalendarEvent, key: string, members: AssignableMember[]): boolean {
  return key === FAMILY_PULSE_KEY ? isUnassignedFamily(event) : involvesMember(event, key, members);
}

/**
 * The Family Pulse bar: one column per member, in order, then Family, each with the number of
 * today's events that involve it. Cancelled occurrences are left out.
 *
 * Privacy (PRD section 4): the counts are taken only from `applyScope(..., "all", userId)`, so
 * another adult's private event never adds to a column, even if the server sent it.
 */
export function pulseColumns(
  events: CalendarEvent[],
  members: AssignableMember[],
  userId: string,
  today: DateKey,
  timeZone: string,
): PulseColumn[] {
  const counted = eventsOnDay(applyScope(events, "all", userId), today, timeZone).filter((e) => !e.isCancelled);
  const count = (key: string) => counted.filter((event) => involves(event, key, members)).length;
  return [
    ...members.map((m) => ({
      key: m.id,
      name: m.member_name,
      color: m.calendar_color,
      isYou: m.user_id === userId,
      count: count(m.id),
    })),
    { key: FAMILY_PULSE_KEY, name: HOME_COPY.pulseFamily, color: NEUTRAL_EVENT_COLOR, isYou: false, count: count(FAMILY_PULSE_KEY) },
  ];
}
