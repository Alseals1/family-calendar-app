import { agendaDays } from "@/lib/calendar/agenda";
import { CALENDAR_COPY } from "@/lib/copy";
import type { DateKey } from "@/lib/dates/all-day";
import type { FilterMember } from "@/lib/events/scope-filter";
import type { CalendarEvent } from "@/lib/events/schema";
import { DaySection } from "./day-section";

type AgendaViewProps = {
  /** The first of the 30 days. */
  start: DateKey;
  /** The viewer's current local day, for the Today badge. */
  today?: DateKey;
  timeZone: string;
  events: CalendarEvent[];
  members: FilterMember[];
  onOpenEvent: (eventKey: string) => void;
};

/** The agenda (CAL-7): the next 30 days that have events, grouped by day. */
export function AgendaView({ start, today, timeZone, events, members, onOpenEvent }: AgendaViewProps) {
  const days = agendaDays(events, start, timeZone);
  if (days.length === 0) return <p className="py-6 text-center text-muted-foreground">{CALENDAR_COPY.noEventsAgenda}</p>;
  return (
    <div className="flex flex-col gap-6">
      {days.map((day) => (
        <DaySection
          key={day.date}
          date={day.date}
          today={today}
          events={day.events}
          members={members}
          timeZone={timeZone}
          onOpenEvent={onOpenEvent}
        />
      ))}
    </div>
  );
}
