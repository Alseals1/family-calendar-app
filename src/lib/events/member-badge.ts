import { HOME_COPY } from "@/lib/copy";
import { eventColor } from "./color";
import type { AssignableMember } from "./members";
import type { CalendarEvent } from "./schema";

export type MemberBadge = { name: string; color: string };

/**
 * Whose event it is, for the name badge (DESIGN.md, Event row): the first member of `members` the
 * event is assigned to (the same one whose color `eventColor` uses, CAL-6); otherwise the creator
 * for a personal event; otherwise "Family" in the neutral gray.
 */
export function eventMemberBadge(event: CalendarEvent, members: AssignableMember[]): MemberBadge {
  const color = eventColor(event, members);
  const assigned = new Set(event.assignedMemberIds);
  const owner =
    members.find((m) => assigned.has(m.id)) ??
    (event.calendar_type === "personal" ? members.find((m) => m.user_id === event.created_by) : undefined);
  return { name: owner?.member_name ?? HOME_COPY.pulseFamily, color };
}
