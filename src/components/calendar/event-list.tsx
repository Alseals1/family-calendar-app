import { eventDays } from "@/lib/dates/ranges";
import { formatDayTime } from "@/lib/events/format";
import type { FilterMember } from "@/lib/events/scope-filter";
import type { CalendarEvent } from "@/lib/events/schema";
import { cn } from "@/lib/utils";
import { EventRow } from "./event-row";

type EventListProps = {
  events: CalendarEvent[];
  members: FilterMember[];
  timeZone: string;
  /** Without it the rows are read-only (EventRow). */
  onOpenEvent?: (eventKey: string) => void;
  whoFor?: (event: CalendarEvent) => string;
  isMuted?: (event: CalendarEvent) => boolean;
  large?: boolean;
  compact?: boolean;
  dense?: boolean;
};

/**
 * A day's events as rows. A row is named by its title, then the time it shows (EventRow): WCAG 2.5.3
 * wants the accessible name to contain the visible text. The day is the heading of the section above it.
 */
export function EventList({ events, members, timeZone, onOpenEvent, whoFor, isMuted, large, compact, dense }: EventListProps) {
  return (
    <ul className={cn("flex flex-col gap-2", dense && "lg:landscape:gap-1")}>
      {events.map((event) => (
        <li key={event.key}>
          <EventRow
            event={event}
            members={members}
            time={formatDayTime(event, timeZone)}
            onOpen={onOpenEvent}
            who={whoFor?.(event)}
            muted={isMuted?.(event)}
            large={large}
            compact={compact}
            // A range that names two dates does not fit in the short time column of a dense row.
            dense={dense && (event.is_all_day || eventDays(event, timeZone).length === 1)}
          />
        </li>
      ))}
    </ul>
  );
}
