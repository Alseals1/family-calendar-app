import type { Tables } from "@/types/database";
import type { CalendarScope } from "./defaults";
import type { CalendarEvent } from "./schema";

export type FilterMember = Pick<Tables<"family_members">, "id" | "user_id" | "calendar_color">;

/**
 * Which events a scope shows (CAL-4). Another adult's private event is dropped in every scope:
 * row level security already withholds it, this is a second line of defense.
 */
export function applyScope(events: CalendarEvent[], scope: CalendarScope, me: string): CalendarEvent[] {
  return events.filter((event) => {
    if (event.visibility === "private" && event.created_by !== me) return false;
    if (scope === "my") return event.created_by === me && event.calendar_type === "personal";
    if (scope === "family") return event.visibility === "family";
    return true;
  });
}

/**
 * Whether an event involves a member (CAL-5): it is assigned to them, or it is a personal event
 * created by that adult. Family events an adult only created involve nobody until they are assigned.
 */
export function involvesMember(event: CalendarEvent, memberId: string, members: FilterMember[]): boolean {
  if (event.assignedMemberIds.includes(memberId)) return true;
  const member = members.find((m) => m.id === memberId);
  return member?.user_id != null && event.calendar_type === "personal" && event.created_by === member.user_id;
}

/**
 * Keeps events that involve any selected member (CAL-5): assigned to them, or a personal event
 * created by a selected adult. An empty selection keeps everything.
 */
export function applyMemberFilter(
  events: CalendarEvent[],
  selectedMemberIds: string[],
  members: FilterMember[],
): CalendarEvent[] {
  if (selectedMemberIds.length === 0) return events;
  return events.filter((event) => selectedMemberIds.some((id) => involvesMember(event, id, members)));
}

/**
 * What the calendar draws: the scope first (CAL-4), then the member filter (CAL-5). Display only:
 * row level security has already limited `events` to what the viewer may see.
 */
export function shownEvents(
  events: CalendarEvent[],
  filters: { scope: CalendarScope; memberIds: string[] },
  members: FilterMember[],
  me: string,
): CalendarEvent[] {
  return applyMemberFilter(applyScope(events, filters.scope, me), filters.memberIds, members);
}
