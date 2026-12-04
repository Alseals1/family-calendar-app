import { CALENDAR_COPY } from "@/lib/copy";
import { formatDayTime, formatEventTime } from "@/lib/events/format";
import type { FilterMember } from "@/lib/events/scope-filter";
import type { CalendarEvent } from "@/lib/events/schema";
import { EventRow } from "./event-row";

type EventListProps = {
  events: CalendarEvent[];
  members: FilterMember[];
  timeZone: string;
  onOpenEvent: (eventId: string) => void;
};

/** A day's events as rows, named like a month chip: the title, then the day and time. */
export function EventList({ events, members, timeZone, onOpenEvent }: EventListProps) {
  return (
    <ul className="flex flex-col divide-y divide-border">
      {events.map((event) => (
        <li key={event.id}>
          <EventRow
            event={event}
            members={members}
            time={formatDayTime(event, timeZone)}
            label={CALENDAR_COPY.eventLabel(event.title, formatEventTime(event, timeZone))}
            onOpen={onOpenEvent}
          />
        </li>
      ))}
    </ul>
  );
}
