import { readableTextColor } from "@/lib/colors/contrast";
import { CALENDAR_COPY, REPEAT_COPY } from "@/lib/copy";
import type { DateKey } from "@/lib/dates/all-day";
import { eventColor } from "@/lib/events/color";
import { eventLabelParts, formatEventTime } from "@/lib/events/format";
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
  onOpen: (eventKey: string) => void;
};

/**
 * An event drawn in a week row: a chip on one day, or a bar across several. Filled with the event's
 * color (CAL-6); a side where the event continues into the next or previous week is square. A
 * repeating event says so in its name only (no room for an icon in a text-xs chip). The viewer's own
 * private event draws neither the hatch nor the lock (its text sits on the member fill and must keep
 * 4.5:1); its name ends with the private label instead (D-28). A cancelled
 * occurrence drops the member fill (T21): the page color, a dashed edge, a member-color dot, the word
 * "Cancelled" and a struck title, so it never relies on color.
 */
export function EventChip({ segment, firstDate, lastDate, members, timeZone, onOpen }: EventChipProps) {
  const { event, startCol, span, lane, continuesBefore, continuesAfter } = segment;
  const background = eventColor(event, members);
  const fill = event.isCancelled ? {} : { backgroundColor: background, color: readableTextColor(background) };
  return (
    <button
      type="button"
      onClick={() => onOpen(event.key)}
      aria-label={CALENDAR_COPY.eventLabel(event.title, formatEventTime(event, timeZone), eventLabelParts(event))}
      data-start={firstDate}
      data-end={lastDate}
      data-continues-before={continuesBefore ? "true" : undefined}
      data-continues-after={continuesAfter ? "true" : undefined}
      style={{
        gridColumn: `${startCol + 1} / span ${span}`,
        gridRow: lane + 2,
        ...fill,
      }}
      className={cn(
        "relative z-10 mb-0.5 min-h-6 truncate px-1 text-left text-xs font-medium focus-ring",
        event.isCancelled && CANCELLED_CHIP_CLASS,
        continuesBefore ? "ml-0 rounded-l-none" : "ml-0.5 rounded-l-control",
        continuesAfter ? "mr-0 rounded-r-none" : "mr-0.5 rounded-r-control",
      )}
    >
      {event.isCancelled ? <CancelledContent title={event.title} color={background} /> : event.title}
    </button>
  );
}

/** A cancelled occurrence's chip or block: no member fill, the page color (sunken), a dashed edge, muted text (AA in both modes). */
export const CANCELLED_CHIP_CLASS = "border border-dashed border-border bg-sunken text-muted-foreground";

/** A member-color dot (a shape, not a side border), the word "Cancelled", then the struck title. */
export function CancelledContent({ title, color }: { title: string; color: string }) {
  return (
    <>
      <span aria-hidden="true" className="mr-1 inline-block size-2 rounded-full align-middle" style={{ backgroundColor: color }} />
      {REPEAT_COPY.cancelled} <span className="line-through">{title}</span>
    </>
  );
}
