import { monthOf } from "@/lib/calendar/month-grid";
import { MONTH_MAX_LANES } from "@/lib/calendar/month-layout";
import type { CalendarView } from "@/lib/calendar/view";
import type { DateKey } from "@/lib/dates/all-day";
import type { WeekStartsOn } from "@/lib/dates/ranges";
import type { FilterMember } from "@/lib/events/scope-filter";
import type { CalendarEvent } from "@/lib/events/schema";
import { AgendaView } from "./agenda-view";
import { MonthView } from "./month-view";
import { WeekView } from "./week-view";

type CalendarBodyProps = {
  view: CalendarView;
  /** The first shown day: for a month, the 1st; for a week, any day in it; for the agenda, day 1. */
  anchor: DateKey;
  today: DateKey;
  timeZone: string;
  weekStartsOn: WeekStartsOn;
  /** Events the viewer may see. */
  events: CalendarEvent[];
  members: FilterMember[];
  wide: boolean;
  selectedDate: DateKey | null;
  onSelectDate: (date: DateKey) => void;
  onOpenEvent: (eventKey: string) => void;
  onShowMore: (date: DateKey) => void;
};

/** The month grid, the week or the agenda, whichever the view names. */
export function CalendarBody({ view, anchor, wide, onShowMore, ...shared }: CalendarBodyProps) {
  if (view === "week") return <WeekView date={anchor} {...shared} />;
  if (view === "agenda") {
    const { today, timeZone, events, members, onOpenEvent } = shared;
    return <AgendaView start={anchor} today={today} timeZone={timeZone} events={events} members={members} onOpenEvent={onOpenEvent} />;
  }
  return (
    <MonthView
      month={monthOf(anchor)}
      maxLanes={wide ? MONTH_MAX_LANES.wide : MONTH_MAX_LANES.narrow}
      onShowMore={onShowMore}
      {...shared}
    />
  );
}
