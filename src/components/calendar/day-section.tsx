import { Plus } from "lucide-react";
import { useId } from "react";
import { dayLabel } from "@/lib/calendar/labels";
import { CALENDAR_COPY } from "@/lib/copy";
import type { DateKey } from "@/lib/dates/all-day";
import type { FilterMember } from "@/lib/events/scope-filter";
import type { CalendarEvent } from "@/lib/events/schema";
import { cn } from "@/lib/utils";
import { EventList } from "./event-list";

type DaySectionProps = {
  date: DateKey;
  /** The viewer's current local day; that section gets the Today badge. */
  today?: DateKey;
  /** The day's events in `eventsOnDay` order. */
  events: CalendarEvent[];
  members: FilterMember[];
  timeZone: string;
  /** These five go to the rows (EventList); `dense` also tightens the heading. */
  onOpenEvent?: (eventKey: string) => void;
  whoFor?: (event: CalendarEvent) => string;
  isMuted?: (event: CalendarEvent) => boolean;
  large?: boolean;
  dense?: boolean;
  /** When given, the section has an "add event" button for this day. */
  onAdd?: (date: DateKey) => void;
};

/** One day as a list section: a sans heading over a hairline (with a Today badge), an optional add button, and its event cards. */
export function DaySection({
  date,
  today,
  events,
  members,
  timeZone,
  onOpenEvent,
  whoFor,
  isMuted,
  large,
  dense,
  onAdd,
}: DaySectionProps) {
  const headingId = useId();
  const label = dayLabel(date);
  const isToday = date === today;
  return (
    <section aria-labelledby={headingId} className={cn("flex flex-col gap-2", dense && "lg:landscape:gap-0.5")}>
      <div
        className={cn(
          "flex min-h-11 items-center gap-2 border-b border-border pl-2",
          dense && "lg:landscape:min-h-0 lg:landscape:pb-0.5",
        )}
      >
        <h3
          id={headingId}
          aria-current={isToday ? "date" : undefined}
          className={cn("min-w-0 text-lg font-bold", dense && "lg:landscape:leading-none")}
        >
          {label}
        </h3>
        {isToday ? (
          <span className="rounded-full bg-primary px-2 py-0.5 text-xs font-semibold text-primary-foreground">
            {CALENDAR_COPY.todayBadge}
          </span>
        ) : null}
        {onAdd ? (
          <button
            type="button"
            aria-label={CALENDAR_COPY.newEventOn(label)}
            onClick={() => onAdd(date)}
            className="ml-auto flex size-11 shrink-0 items-center justify-center rounded-control transition-colors duration-(--duration-fast) hover:bg-accent focus-ring-inset"
          >
            <Plus aria-hidden="true" className="size-4" />
          </button>
        ) : null}
      </div>
      {events.length > 0 ? (
        <EventList
          events={events}
          members={members}
          timeZone={timeZone}
          onOpenEvent={onOpenEvent}
          whoFor={whoFor}
          isMuted={isMuted}
          large={large}
          dense={dense}
        />
      ) : (
        <p className="px-2 py-3 text-sm text-muted-foreground">{CALENDAR_COPY.noEventsDay}</p>
      )}
    </section>
  );
}
