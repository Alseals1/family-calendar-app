import { readableTextColor } from "@/lib/colors/contrast";
import { CALENDAR_COPY } from "@/lib/copy";
import type { DateKey } from "@/lib/dates/all-day";
import { eventColor } from "@/lib/events/color";
import { formatEventTime } from "@/lib/events/format";
import type { FilterMember } from "@/lib/events/scope-filter";
import type { WeekSegment } from "@/lib/calendar/month-layout";
import { cn } from "@/lib/utils";

type EventChipProps = {
  segment: WeekSegment;
  /** The first and last day this bar covers in its week row. */
  firstDate: DateKey;
  lastDate: DateKey;
  members: FilterMember[];
  timeZone: string;
  onOpen: (eventId: string) => void;
};

/**
 * An event drawn in a week row: a chip on one day, or a bar across several. Filled with the event's
 * color (CAL-6); a side where the event continues into the next or previous week is square.
 */
export function EventChip({ segment, firstDate, lastDate, members, timeZone, onOpen }: EventChipProps) {
  const { event, startCol, span, lane, continuesBefore, continuesAfter } = segment;
  const background = eventColor(event, members);
  return (
    <button
      type="button"
      onClick={() => onOpen(event.id)}
      aria-label={CALENDAR_COPY.eventLabel(event.title, formatEventTime(event, timeZone))}
      data-start={firstDate}
      data-end={lastDate}
      data-continues-before={continuesBefore ? "true" : undefined}
      data-continues-after={continuesAfter ? "true" : undefined}
      style={{
        gridColumn: `${startCol + 1} / span ${span}`,
        gridRow: lane + 2,
        backgroundColor: background,
        color: readableTextColor(background),
      }}
      className={cn(
        "relative z-10 mb-0.5 min-h-6 truncate px-1 text-left text-xs font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
        continuesBefore ? "ml-0 rounded-l-none" : "ml-0.5 rounded-l-md",
        continuesAfter ? "mr-0 rounded-r-none" : "mr-0.5 rounded-r-md",
      )}
    >
      {event.title}
    </button>
  );
}
