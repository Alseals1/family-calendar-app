import { CalendarDays } from "lucide-react";
import { useId, type RefObject } from "react";
import { DaySection } from "@/components/calendar/day-section";
import { EventList } from "@/components/calendar/event-list";
import { EmptyState } from "@/components/layout/empty-state";
import { Button } from "@/components/ui/button";
import { homeSchedule } from "@/lib/calendar/home";
import { dayLabel } from "@/lib/calendar/labels";
import { EVENT_COPY, HOME_COPY } from "@/lib/copy";
import type { DateKey } from "@/lib/dates/all-day";
import type { FilterMember } from "@/lib/events/scope-filter";
import type { CalendarEvent } from "@/lib/events/schema";
import { SECTION_HEADING_CLASS } from "@/components/layout/section";

type HomeScheduleProps = {
  /** The viewer's current local day. */
  today: DateKey;
  timeZone: string;
  events: CalendarEvent[];
  members: FilterMember[];
  onOpenEvent: (eventKey: string) => void;
  onAdd: () => void;
  /** Lets the screen move focus to the "Today" heading. */
  headingRef?: RefObject<HTMLHeadingElement | null>;
};

/** Today's events and the next 7 days (UI-2), or one empty state when there is nothing in either. */
export function HomeSchedule({ today, timeZone, events, members, onOpenEvent, onAdd, headingRef }: HomeScheduleProps) {
  const todayId = useId();
  const upcomingId = useId();
  const schedule = homeSchedule(events, today, timeZone);

  if (schedule.today.length === 0 && schedule.upcoming.length === 0) {
    return (
      <EmptyState
        icon={CalendarDays}
        title={HOME_COPY.emptyTitle}
        body={HOME_COPY.emptyBody}
        action={<Button onClick={onAdd}>{EVENT_COPY.newEventButton}</Button>}
      />
    );
  }

  return (
    // min-w-0 lets a long unbroken title wrap instead of widening the page.
    <div className="grid gap-8 lg:grid-cols-2 lg:items-start">
      <section aria-labelledby={todayId} className="flex min-w-0 flex-col gap-2">
        <h2 ref={headingRef} tabIndex={-1} id={todayId} className={SECTION_HEADING_CLASS}>
          {HOME_COPY.todayHeading}
        </h2>
        <p className="text-sm text-muted-foreground">{dayLabel(today)}</p>
        {schedule.today.length > 0 ? (
          <EventList events={schedule.today} members={members} timeZone={timeZone} onOpenEvent={onOpenEvent} />
        ) : (
          <p className="py-3 text-muted-foreground">{HOME_COPY.noEventsToday}</p>
        )}
      </section>
      <section aria-labelledby={upcomingId} className="flex min-w-0 flex-col gap-6">
        <h2 id={upcomingId} className={SECTION_HEADING_CLASS}>
          {HOME_COPY.upcomingHeading}
        </h2>
        {schedule.upcoming.length > 0 ? (
          schedule.upcoming.map((day) => (
            <DaySection
              key={day.date}
              date={day.date}
              events={day.events}
              members={members}
              timeZone={timeZone}
              onOpenEvent={onOpenEvent}
            />
          ))
        ) : (
          <p className="py-3 text-muted-foreground">{HOME_COPY.noEventsUpcoming}</p>
        )}
      </section>
    </div>
  );
}
