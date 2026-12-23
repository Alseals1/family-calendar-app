import { DaySection } from "@/components/calendar/day-section";
import { HOME_COPY } from "@/lib/copy";
import type { DateKey } from "@/lib/dates/all-day";
import type { CalendarEvent } from "@/lib/events/schema";
import { DisplayColumn } from "./display-column";
import type { DisplayRows } from "./display-rows";

type DisplayUpcomingProps = { days: { date: DateKey; events: CalendarEvent[] }[]; now: Date; rows: DisplayRows };

/** The 7 days after today that have events, by day. */
export function DisplayUpcoming({ days, now, rows }: DisplayUpcomingProps) {
  return (
    <DisplayColumn title={HOME_COPY.upcomingHeading} tick={now.getTime()}>
      {days.length > 0 ? (
        days.map((day) => <DaySection key={day.date} date={day.date} events={day.events} {...rows} dense />)
      ) : (
        <p className="py-2 text-muted-foreground">{HOME_COPY.noEventsUpcoming}</p>
      )}
    </DisplayColumn>
  );
}
