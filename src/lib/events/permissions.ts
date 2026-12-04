import type { CalendarEvent } from "./schema";

/** EVT-8, D-03: the creator can always edit; any adult can edit and delete a Family event. */
export function canEditEvent(event: CalendarEvent, userId: string): boolean {
  return event.created_by === userId || event.visibility === "family";
}

/** Only the creator changes who sees an event. A new event (`null`) belongs to the viewer. */
export function canChangeVisibility(event: CalendarEvent | null, userId: string): boolean {
  return event === null || event.created_by === userId;
}
