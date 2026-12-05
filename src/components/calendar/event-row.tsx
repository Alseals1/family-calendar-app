import { eventColor } from "@/lib/events/color";
import type { FilterMember } from "@/lib/events/scope-filter";
import type { CalendarEvent } from "@/lib/events/schema";

type EventRowProps = {
  event: CalendarEvent;
  members: FilterMember[];
  /** The time text shown on the right. */
  time: string;
  /** The accessible name, when it should differ from the visible text. */
  label?: string;
  onOpen: (eventId: string) => void;
};

/** One event as a list row: its color dot (CAL-6), the title and a time line. Opens the details. */
export function EventRow({ event, members, time, label, onOpen }: EventRowProps) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => onOpen(event.id)}
      className="flex min-h-11 w-full items-center gap-3 rounded-control px-2 py-2 text-left transition-colors duration-(--duration-fast) hover:bg-accent focus-ring-inset"
    >
      <span
        aria-hidden="true"
        className="size-4 shrink-0 rounded-full"
        style={{ backgroundColor: eventColor(event, members) }}
      />
      <span className="min-w-0 flex-1 break-words font-medium">{event.title}</span>
      {/* A space between the flex items is not drawn, but it keeps the title and time apart in the
          button's text, which a "label in name" check (WCAG 2.5.3) compares with the name. */}{" "}
      <span className="shrink-0 text-sm text-muted-foreground tabular-nums">{time}</span>
    </button>
  );
}
