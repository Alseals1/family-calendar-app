import { CalendarArrowDown, Lock, Repeat } from "lucide-react";
import { CALENDAR_COPY, REPEAT_COPY } from "@/lib/copy";
import { readableTextColor } from "@/lib/colors/contrast";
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
 * a lock, and its name ends with the private label (D-28, `isOwnPrivateMark`). An imported event (T23)
 * shows CalendarArrowDown after the title and its name ends with its source. Opens the details.
 */
export function EventRow({ event, members, time, label, onOpen }: EventRowProps) {
  const isPrivate = isOwnPrivateMark(event);
  // Night Calendar (D-30): an ordinary event is filled with its member color, with readable text on top.
  // Private and cancelled rows keep the bar and their own marks; their text stays muted.
  const color = eventColor(event, members);
  const filled = !isPrivate && !event.isCancelled;
  const mutedText = filled ? undefined : "text-muted-foreground";
  return (
    <button
      type="button"
      aria-label={label ?? CALENDAR_COPY.eventLabel(event.title, time, eventLabelParts(event))}
      onClick={() => onOpen(event.key)}
      data-visibility={isPrivate ? "private" : undefined}
      style={
        filled
          ? { backgroundColor: color, color: readableTextColor(color), borderLeftColor: color }
          : { borderLeftColor: color }
      }
      className={cn(
        "flex min-h-11 w-full items-center gap-3 rounded-control border border-l-4 border-border px-3 py-2 text-left transition-colors duration-(--duration-fast) focus-ring",
        filled ? "hover:brightness-95" : "bg-surface hover:bg-accent",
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
            <Lock aria-hidden="true" className={cn("ml-1.5 inline size-4 align-text-bottom", mutedText)} />
          ) : null}
          {event.repeat ? (
            <Repeat aria-hidden="true" className={cn("ml-1.5 inline size-4 align-text-bottom", mutedText)} />
          ) : null}
          {event.feedId ? (
            <CalendarArrowDown aria-hidden="true" className={cn("ml-1.5 inline size-4 align-text-bottom", mutedText)} />
          ) : null}
        </span>
        {/* A space between the wrapped items is not drawn, but it keeps the title and time apart in the
            button's text, which a "label in name" check (WCAG 2.5.3) compares with the name. */}{" "}
        <span className={cn("max-w-full text-sm mono-figures", mutedText)}>{time}</span>
      </span>
    </button>
  );
}
