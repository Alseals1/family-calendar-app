import { FAMILY_COLUMN_ID, inPulseColumn } from "@/lib/calendar/pulse";
import { HOME_COPY } from "@/lib/copy";
import { toFilterMembers, type DisplayMember } from "@/lib/display/snapshot";
import type { FilterMember } from "@/lib/events/scope-filter";
import type { CalendarEvent } from "@/lib/events/schema";

/** What every list of rows on the display shares: read-only, large, named, and muted by the highlight. */
export type DisplayRows = {
  members: FilterMember[];
  timeZone: string;
  whoFor: (event: CalendarEvent) => string;
  isMuted?: (event: CalendarEvent) => boolean;
  large: true;
};

export function displayRows(members: DisplayMember[], timeZone: string, selectedId: string | null): DisplayRows {
  return {
    members: toFilterMembers(members),
    timeZone,
    // The same words as the Pulse columns, so a card's color is never the only cue.
    whoFor: (event) =>
      inPulseColumn(event, FAMILY_COLUMN_ID)
        ? HOME_COPY.pulseFamily
        : members
            .filter((m) => inPulseColumn(event, m.id))
            .map((m) => m.name)
            .join(", "),
    large: true,
    isMuted: selectedId === null ? undefined : (event) => !inPulseColumn(event, selectedId),
  };
}
