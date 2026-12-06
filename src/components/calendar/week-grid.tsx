import { dayNumber, weekdayLabels, weekHeaderLabel } from "@/lib/calendar/labels";
import { isLongEvent } from "@/lib/calendar/day-layout";
import { weekDays } from "@/lib/calendar/week";
import type { DateKey } from "@/lib/dates/all-day";
import type { WeekStartsOn } from "@/lib/dates/ranges";
import type { FilterMember } from "@/lib/events/scope-filter";
import type { CalendarEvent } from "@/lib/events/schema";
import { cn } from "@/lib/utils";
import { WEEK_GRID_COLUMNS } from "./week-columns";
import { WeekAllDayStrip } from "./week-all-day-strip";
import { WeekTimeGrid } from "./week-time-grid";

type WeekGridProps = {
  date: DateKey;
  today: DateKey;
  timeZone: string;
  weekStartsOn: WeekStartsOn;
  events: CalendarEvent[];
  members: FilterMember[];
  selectedDate: DateKey | null;
  onSelectDate: (date: DateKey) => void;
  onOpenEvent: (eventKey: string) => void;
};

/** The week on a wide screen (CAL-1): day buttons, the all-day strip, then the 24-hour time grid. */
export function WeekGrid({ date, today, timeZone, weekStartsOn, events, members, selectedDate, onSelectDate, onOpenEvent }: WeekGridProps) {
  const week = weekDays(date, weekStartsOn);
  const weekdays = weekdayLabels(weekStartsOn);
  const long = events.filter((event) => isLongEvent(event, timeZone));
  const single = events.filter((event) => !isLongEvent(event, timeZone));
  return (
    <div className="overflow-hidden border-b border-border">
      <div className="overflow-y-hidden border-b border-border [scrollbar-gutter:stable]">
        <div className="grid" style={{ gridTemplateColumns: WEEK_GRID_COLUMNS }}>
          <div aria-hidden="true" />
          {week.map((day, col) => (
            <button
              key={day}
              type="button"
              aria-label={weekHeaderLabel(day, weekdays[col])}
              aria-current={day === today ? "date" : undefined}
              data-selected={day === selectedDate ? "true" : undefined}
              onClick={() => onSelectDate(day)}
              className={cn(
                "flex min-h-11 flex-col items-center justify-center border-l border-border py-1 text-xs text-muted-foreground transition-colors duration-(--duration-fast) hover:bg-accent focus-ring-inset",
                day === selectedDate && "ring-2 ring-inset ring-ring",
              )}
            >
              <span>{weekdays[col]}</span>{" "}
              {/* The space is not drawn in a flex column; it keeps the weekday and number apart in the button's text (WCAG 2.5.3). */}
              <span
                className={cn(
                  "flex size-6 items-center justify-center rounded-full font-display text-sm font-medium tabular-nums text-foreground",
                  day === today && "bg-primary font-semibold text-primary-foreground",
                )}
              >
                {dayNumber(day)}
              </span>
            </button>
          ))}
        </div>
      </div>
      <div className="overflow-y-hidden [scrollbar-gutter:stable]">
        <WeekAllDayStrip week={week} events={long} members={members} timeZone={timeZone} onOpenEvent={onOpenEvent} />
      </div>
      <WeekTimeGrid week={week} events={single} members={members} timeZone={timeZone} onOpenEvent={onOpenEvent} />
    </div>
  );
}
