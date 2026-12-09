import { Lock, Repeat } from "lucide-react";
import { CALENDAR_COPY, REPEAT_COPY } from "@/lib/copy";
import { eventColor } from "@/lib/events/color";
import { eventLabelParts } from "@/lib/events/format";
import { isOwnPrivateMark } from "@/lib/events/privacy-mark";
import type { FilterMember } from "@/lib/events/scope-filter";
import type { CalendarEvent } from "@/lib/events/schema";
import { cn } from "@/lib/utils";

type EventRowProps = {
  event: CalendarEvent;
  members: FilterMember[];
  /** The time text: right of the title, or under it when both do not fit. */
  time: string;
  /** The accessible name; by default the title, the time, then "Cancelled" and the repeat (T21). */
  label?: string;
  onOpen: (eventKey: string) => void;
};

/**
 * One event as a list row (DESIGN.md, Event card): a card on surface with a 4 px bar in the event's
 * color (CAL-6), the title and the time in mono figures. They share one wrapping line, so the time
 * drops under the title when both do not fit. The viewer's own private event sits on the hatch with
 * a lock, and its name ends with the private label (D-28, `isOwnPrivateMark`). Opens the details.
 */
export function EventRow({ event, members, time, label, onOpen }: EventRowProps) {
  const isPrivate = isOwnPrivateMark(event);
  return (
    <button
      type="button"
      aria-label={label ?? CALENDAR_COPY.eventLabel(event.title, time, eventLabelParts(event))}
      onClick={() => onOpen(event.key)}
      data-visibility={isPrivate ? "private" : undefined}
      style={{ borderLeftColor: eventColor(event, members) }}
      className={cn(
        "flex min-h-11 w-full items-center gap-3 rounded-control border border-l-4 border-border bg-surface px-3 py-2 text-left transition-colors duration-(--duration-fast) hover:bg-accent focus-ring",
        isPrivate && "bg-hatch",
      )}
    >
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
        <span className="min-w-0 grow break-words font-bold">
          {event.isCancelled ? (
            <>
              <span className="text-sm font-semibold text-muted-foreground">{REPEAT_COPY.cancelled}</span>{" "}
              <span className="text-muted-foreground line-through">{event.title}</span>
            </>
          ) : (
            event.title
          )}
          {isPrivate ? (
            <Lock aria-hidden="true" className="ml-1.5 inline size-4 align-text-bottom text-muted-foreground" />
          ) : null}
          {event.repeat ? (
            <Repeat aria-hidden="true" className="ml-1.5 inline size-4 align-text-bottom text-muted-foreground" />
          ) : null}
        </span>
        {/* A space between the wrapped items is not drawn, but it keeps the title and time apart in the
            button's text, which a "label in name" check (WCAG 2.5.3) compares with the name. */}{" "}
        <span className="max-w-full text-sm text-muted-foreground mono-figures">{time}</span>
      </span>
    </button>
  );
}
