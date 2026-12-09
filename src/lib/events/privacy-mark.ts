import type { CalendarEvent } from "./schema";

/**
 * Whether a list row or week block draws the privacy mark (the hatch and the lock, D-28) for this
 * event. It keys on `visibility === "private"` alone, and that is safe: row level security never
 * returns another adult's private event, and `applyScope` (scope-filter.ts) drops any that slips
 * through, so a private event that reaches a leaf component is always the viewer's own. The mark
 * adds no data: it only restyles an event the viewer can already see.
 */
export function isOwnPrivateMark(event: Pick<CalendarEvent, "visibility">): boolean {
  return event.visibility === "private";
}
