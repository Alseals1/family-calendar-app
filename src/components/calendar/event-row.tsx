import { eventColor } from "@/lib/events/color";
import type { FilterMember } from "@/lib/events/scope-filter";
import type { CalendarEvent } from "@/lib/events/schema";

type EventRowProps = {
  event: CalendarEvent;
  members: FilterMember[];
  /** The time text: right of the title, or under it when both do not fit. */
  time: string;
  /** The accessible name, when it should differ from the visible text. */
  label?: string;
  onOpen: (eventKey: string) => void;
};

/** One event as a list row: its color dot (CAL-6), the title and the time. They share one wrapping line, so the time drops under the title when both do not fit. Opens the details. */
export function EventRow({ event, members, time, label, onOpen }: EventRowProps) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => onOpen(event.key)}
      className="flex min-h-11 w-full items-center gap-3 rounded-control px-2 py-2 text-left transition-colors duration-(--duration-fast) hover:bg-accent focus-ring-inset"
    >
      <span
        aria-hidden="true"
        className="size-4 shrink-0 rounded-full"
        style={{ backgroundColor: eventColor(event, members) }}
      />
      <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3">
        <span className="min-w-0 grow break-words font-medium">{event.title}</span>
        {/* A space between the wrapped items is not drawn, but it keeps the title and time apart in the
            button's text, which a "label in name" check (WCAG 2.5.3) compares with the name. */}{" "}
        <span className="max-w-full text-sm text-muted-foreground tabular-nums">{time}</span>
      </span>
    </button>
  );
}
