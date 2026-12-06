import { CALENDAR_COPY } from "@/lib/copy";
import { formatDayTime } from "@/lib/events/format";
import type { FilterMember } from "@/lib/events/scope-filter";
import type { CalendarEvent } from "@/lib/events/schema";
import { EventRow } from "./event-row";

type EventListProps = {
  events: CalendarEvent[];
  members: FilterMember[];
  timeZone: string;
  onOpenEvent: (eventKey: string) => void;
};

/**
 * A day's events as rows. A row is named by its title, then the time it shows: WCAG 2.5.3 wants the
 * accessible name to contain the visible text. The day is the heading of the section above it.
 */
export function EventList({ events, members, timeZone, onOpenEvent }: EventListProps) {
  return (
    <ul className="flex flex-col divide-y divide-border">
      {events.map((event) => (
        <li key={event.key}>
          <EventRow
            event={event}
            members={members}
            time={formatDayTime(event, timeZone)}
            label={CALENDAR_COPY.eventLabel(event.title, formatDayTime(event, timeZone))}
            onOpen={onOpenEvent}
          />
        </li>
      ))}
    </ul>
  );
}
