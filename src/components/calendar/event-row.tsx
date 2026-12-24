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
  /** Opens the details. Without it the row is plain text: the wall display has nothing to open (T34). */
  onOpen?: (eventKey: string) => void;
  /** Who the event is for, in words, where no details view can say it. */
  who?: string;
  /** Another person is highlighted: the card gives up its fill (DESIGN.md, Event card, Selected). */
  muted?: boolean;
  /** For reading across a room (T34): a large title on its own line, with the time and `who` under it. */
  large?: boolean;
  /** With `large`, on a landscape wall display: one line for title, time and `who`; a long title takes two. */
  compact?: boolean;
  /**
   * With `large`, on a landscape wall display: one line when title, time and `who` fit; otherwise the
   * title has its own lines. Nothing is clamped.
   */
  dense?: boolean;
};

/**
 * One event as a list row (DESIGN.md, Event card): a card on surface with a 4 px bar in the event's
 * color (CAL-6), the title and the time in mono figures. They share one wrapping line, so the time
 * drops under the title when both do not fit. The viewer's own private event sits on the hatch with
 * a lock, and its name ends with the private label (D-28, `isOwnPrivateMark`). An imported event (T23)
 * shows CalendarArrowDown after the title and its name ends with its source.
 */
export function EventRow({
  event,
  members,
  time,
  label,
  onOpen,
  who,
  muted = false,
  large = false,
  compact = false,
  dense = false,
}: EventRowProps) {
  const isPrivate = isOwnPrivateMark(event);
  // Night Calendar (D-30): an ordinary event is filled with its member color, with readable text on top.
  // Private and cancelled rows keep the bar and their own marks; their text stays muted.
  const color = eventColor(event, members);
  const filled = !isPrivate && !event.isCancelled && !muted;
  const mutedText = filled ? undefined : "text-muted-foreground";
  const style = filled
    ? { backgroundColor: color, color: readableTextColor(color), borderLeftColor: color }
    : { borderLeftColor: color };
  const className = cn(
    "flex min-h-11 w-full items-center gap-3 rounded-control border border-l-4 border-border px-3 py-2 text-left",
    !filled && (muted ? "bg-background text-muted-foreground" : "bg-surface"),
    isPrivate && "bg-hatch",
    (compact || dense) && "lg:landscape:min-h-0 lg:landscape:py-0.5",
    // At this size a grey rule around a fill shows as a notch at the corners; the fill runs under a clear one.
    filled && large && "border-y-transparent border-r-transparent",
  );
  const { repeats } = eventLabelParts(event);
  const timeAndWho = (
    <>
      <span
        className={cn(
          "max-w-full text-sm mono-figures",
          compact && "lg:landscape:shrink-0",
          // 11ch holds "10:00 AM –" with its letter spacing, so a range breaks into two lines, not three.
          dense && "lg:landscape:max-w-[11ch] lg:landscape:shrink-0 lg:landscape:leading-none",
          mutedText,
        )}
      >
        {time}
      </span>
      {who ? (
        <span
          className={cn(
            "min-w-0 break-words text-sm font-semibold",
            compact && "lg:landscape:max-w-1/3",
            dense && "lg:landscape:leading-tight",
            mutedText,
          )}
        >
          {who}
        </span>
      ) : null}
    </>
  );
  const content = (
    <span className={cn("flex min-w-0 flex-1 flex-wrap items-center gap-x-3", compact && "lg:landscape:flex-nowrap")}>
      <span
        className={cn(
          "min-w-0 grow break-words font-bold",
          large && "basis-full text-2xl",
          compact && "lg:landscape:line-clamp-2 lg:landscape:basis-0 lg:landscape:pb-0.5",
          dense && "lg:landscape:basis-auto lg:landscape:pb-0.5",
        )}
      >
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
      {dense ? (
        // The time and `who` move under a long title together.
        <span className="contents lg:landscape:flex lg:landscape:min-w-0 lg:landscape:max-w-full lg:landscape:items-center lg:landscape:gap-x-3">
          {timeAndWho}
        </span>
      ) : (
        timeAndWho
      )}
      {/* A button says this in its name; a read-only row has none, and the icon alone is not enough. */}
      {!onOpen && repeats ? <span className="sr-only"> {repeats}</span> : null}
    </span>
  );

  if (!onOpen) {
    return (
      <div data-event-row style={style} className={className}>
        {content}
      </div>
    );
  }
  return (
    <button
      type="button"
      aria-label={label ?? CALENDAR_COPY.eventLabel(event.title, time, eventLabelParts(event))}
      onClick={() => onOpen(event.key)}
      data-visibility={isPrivate ? "private" : undefined}
      style={style}
      className={cn(
        className,
        "transition-colors duration-(--duration-fast) focus-ring",
        filled ? "hover:brightness-95" : "hover:bg-accent",
      )}
    >
      {content}
    </button>
  );
}
