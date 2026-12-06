import { eventsOnDay } from "@/lib/calendar/month-layout";
import { weekDays } from "@/lib/calendar/week";
import type { DateKey } from "@/lib/dates/all-day";
import type { WeekStartsOn } from "@/lib/dates/ranges";
import type { FilterMember } from "@/lib/events/scope-filter";
import type { CalendarEvent } from "@/lib/events/schema";
import { DaySection } from "./day-section";

type WeekListProps = {
  /** Any day of the week to show. */
  date: DateKey;
  today: DateKey;
  timeZone: string;
  weekStartsOn: WeekStartsOn;
  events: CalendarEvent[];
  members: FilterMember[];
  onSelectDate: (date: DateKey) => void;
  onOpenEvent: (eventKey: string) => void;
};

/** The week on a phone (CAL-1): seven day sections in order, each with its events. */
export function WeekList({ date, today, timeZone, weekStartsOn, events, members, onSelectDate, onOpenEvent }: WeekListProps) {
  return (
    <div className="flex flex-col gap-6">
      {weekDays(date, weekStartsOn).map((day) => (
        <DaySection
          key={day}
          date={day}
          today={today}
          events={eventsOnDay(events, day, timeZone)}
          members={members}
          timeZone={timeZone}
          onOpenEvent={onOpenEvent}
          onAdd={onSelectDate}
        />
      ))}
    </div>
  );
}
