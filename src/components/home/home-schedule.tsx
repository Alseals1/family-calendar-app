import { CalendarCheck, CalendarDays } from "lucide-react";
import { useId } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { SECTION_HEADING_CLASS } from "@/components/layout/section";
import { homeSchedule } from "@/lib/calendar/home";
import { dayTag } from "@/lib/calendar/labels";
import { involves } from "@/lib/calendar/pulse";
import { nowTime, splitAtNow } from "@/lib/calendar/now-line";
import { HOME_COPY } from "@/lib/copy";
import type { DateKey } from "@/lib/dates/all-day";
import type { AssignableMember } from "@/lib/events/members";
import type { CalendarEvent } from "@/lib/events/schema";
import { cn } from "@/lib/utils";
import { TimetableList } from "./timetable-list";
import type { RowEmphasis } from "./timetable-row";

type HomeScheduleProps = {
  /** The viewer's current local day. */
  today: DateKey;
  /** The current time, for the now line. */
  now: Date;
  timeZone: string;
  events: CalendarEvent[];
  members: AssignableMember[];
  /** The Pulse column that is selected, or null. */
  selected: string | null;
  onOpenEvent: (eventKey: string) => void;
};

// A mono, uppercase tag (DESIGN.md, Typography): section titles and day tags are times and counts.
const TAG_CLASS = "text-sm font-bold uppercase mono-figures";

/**
 * Today as a timetable with the now line, and the next 7 days grouped by day (DESIGN.md, Layout).
 * One column on a phone; from `lg`, Today at about 55% and Next 7 days at about 45%. While a person is
 * selected in the Pulse bar, their rows are emphasized in both lists and the rest are muted.
 */
export function HomeSchedule({ today, now, timeZone, events, members, selected, onOpenEvent }: HomeScheduleProps) {
  const todayId = useId();
  const upcomingId = useId();
  const schedule = homeSchedule(events, today, timeZone);

  if (schedule.today.length === 0 && schedule.upcoming.length === 0) {
    return <EmptyState icon={CalendarDays} title={HOME_COPY.emptyTitle} body={HOME_COPY.emptyBody} />;
  }

  const emphasisOf = (event: CalendarEvent): RowEmphasis =>
    selected === null ? "none" : involves(event, selected, members) ? "selected" : "muted";
  const { started, upcoming: yetToCome } = splitAtNow(schedule.today, now);
  const todayCount = schedule.today.filter((event) => !event.isCancelled).length;
  const nextDay = schedule.upcoming[0]?.date;

  return (
    // The bottom padding lets the last row scroll clear of the phone's + Event pill.
    <div className="grid gap-8 pb-12 md:pb-0 lg:grid-cols-20 lg:items-start">
      <section aria-labelledby={todayId} className="flex flex-col gap-3 lg:col-span-11">
        <h2 id={todayId} className={cn(SECTION_HEADING_CLASS, TAG_CLASS)}>
          {HOME_COPY.todayTitle(todayCount)}
        </h2>
        {schedule.today.length > 0 ? (
          <TimetableList
            events={[...started, ...yetToCome]}
            day={today}
            timeZone={timeZone}
            members={members}
            emphasisOf={emphasisOf}
            onOpenEvent={onOpenEvent}
            nowLine={{ time: nowTime(now, timeZone), index: started.length }}
          >
            {yetToCome.length === 0 ? (
              <li className="flex items-center gap-3 py-3 text-muted-foreground">
                <CalendarCheck aria-hidden="true" className="size-5 shrink-0" />
                <span className="text-base font-semibold">{HOME_COPY.nothingElseToday}</span>
                {nextDay ? <span className="ml-auto text-xs font-bold uppercase mono-figures">{dayTag(nextDay)}</span> : null}
              </li>
            ) : null}
          </TimetableList>
        ) : (
          <p className="py-3 text-muted-foreground">{HOME_COPY.noEventsToday}</p>
        )}
      </section>
      <section aria-labelledby={upcomingId} className="flex flex-col gap-6 lg:col-span-9">
        <h2 id={upcomingId} className={cn(SECTION_HEADING_CLASS, TAG_CLASS)}>
          {HOME_COPY.upcomingHeading}
        </h2>
        {schedule.upcoming.length > 0 ? (
          schedule.upcoming.map((day) => (
            <DayGroup
              key={day.date}
              date={day.date}
              events={day.events}
              timeZone={timeZone}
              members={members}
              emphasisOf={emphasisOf}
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

type DayGroupProps = {
  date: DateKey;
  events: CalendarEvent[];
  timeZone: string;
  members: AssignableMember[];
  emphasisOf: (event: CalendarEvent) => RowEmphasis;
  onOpenEvent: (eventKey: string) => void;
};

/** One day of the next 7 days: a mono day tag over a hairline, then its rows. */
function DayGroup({ date, events, timeZone, members, emphasisOf, onOpenEvent }: DayGroupProps) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-2">
      <h3 id={headingId} className={cn("border-b border-border pb-1 text-muted-foreground", TAG_CLASS)}>
        {dayTag(date)}
      </h3>
      <TimetableList
        events={events}
        day={date}
        timeZone={timeZone}
        members={members}
        emphasisOf={emphasisOf}
        onOpenEvent={onOpenEvent}
      />
    </section>
  );
}
