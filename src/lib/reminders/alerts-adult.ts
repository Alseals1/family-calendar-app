import { eventPeople } from "@/lib/calendar/overlaps";
import type { CalendarEvent } from "@/lib/events/schema";
import type { FilterMember } from "@/lib/events/scope-filter";

/**
 * Whether an event the adult can see is one they are reminded about (D-41): everything except what
 * is only the other adult's, by the D-25 rule for whose event it is. A child's event and an
 * unassigned family event are for both adults. This is the TypeScript twin of the same rule in
 * private.adult_occurrences; it never widens what row level security returned.
 */
export function alertsAdult(event: CalendarEvent, members: FilterMember[], myMemberId: string): boolean {
  const people = eventPeople(event, members);
  if (people.length === 0) return event.calendar_type === "family";
  return people.some((id) => id === myMemberId || members.find((m) => m.id === id)?.user_id === null);
}
