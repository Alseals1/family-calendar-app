import type { CalendarEvent } from "./schema";

/** T23 (#78): an event brought in from a subscribed calendar. */
export function isImported(event: CalendarEvent): boolean {
  return event.feedId !== null;
}

/**
 * EVT-8, D-03: the creator can always edit; any adult can edit and delete a Family event.
 * Imported events are read-only for everyone (D-34); RLS refuses their writes too.
 */
export function canEditEvent(event: CalendarEvent, userId: string): boolean {
  if (isImported(event)) return false;
  return event.created_by === userId || event.visibility === "family";
}

/** Only the creator changes who sees an event. A new event (`null`) belongs to the viewer. */
export function canChangeVisibility(event: CalendarEvent | null, userId: string): boolean {
  return event === null || event.created_by === userId;
}
