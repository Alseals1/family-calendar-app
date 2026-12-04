import { Fragment } from "react";
import { CALENDAR_COPY } from "@/lib/copy";
import { dayLabel, dayNumber } from "@/lib/calendar/labels";
import { hiddenCounts, layoutWeek } from "@/lib/calendar/month-layout";
import { monthOf, type MonthKey } from "@/lib/calendar/month-grid";
import type { DateKey } from "@/lib/dates/all-day";
import type { FilterMember } from "@/lib/events/scope-filter";
import type { CalendarEvent } from "@/lib/events/schema";
import { cn } from "@/lib/utils";
import { EventChip } from "./event-chip";

// Row 1 holds only date numbers, which sit in the day buttons that span every row, so it needs its own height.
const DATE_ROW_HEIGHT = "calc(var(--spacing) * 7)";

type MonthWeekRowProps = {
  week: DateKey[];
  month: MonthKey;
  today: DateKey;
  selectedDate: DateKey | null;
  events: CalendarEvent[];
  members: FilterMember[];
  timeZone: string;
  maxLanes: number;
  onSelectDate: (date: DateKey) => void;
  onOpenEvent: (eventId: string) => void;
  onShowMore: (date: DateKey) => void;
};

/**
 * One week: a 7-column grid. Row 1 is the date numbers, then one row per lane, then "+N more". Each
 * day is a button spanning every row behind the chips, so a chip is never inside another button.
 * Each day's elements are together, in column order, so the tab order follows the days.
 */
export function MonthWeekRow({
  week,
  month,
  today,
  selectedDate,
  events,
  members,
  timeZone,
  maxLanes,
  onSelectDate,
  onOpenEvent,
  onShowMore,
}: MonthWeekRowProps) {
  const segments = layoutWeek(week, events, timeZone);
  const hidden = hiddenCounts(segments, maxLanes);
  const moreRow = maxLanes + 2;
  return (
    <div
      className="grid grid-cols-7 border-t border-border"
      style={{ gridTemplateRows: `${DATE_ROW_HEIGHT} repeat(${maxLanes}, auto) auto` }}
    >
      {week.map((date, col) => {
        const label = dayLabel(date);
        const isToday = date === today;
        const shown = segments.filter((s) => s.startCol === col && s.lane < maxLanes);
        return (
          <Fragment key={date}>
            <button
              type="button"
              aria-label={CALENDAR_COPY.newEventOn(label)}
              aria-current={isToday ? "date" : undefined}
              data-selected={date === selectedDate ? "true" : undefined}
              onClick={() => onSelectDate(date)}
              style={{ gridColumn: col + 1, gridRow: "1 / -1" }}
              className={cn(
                "flex min-h-20 flex-col items-start border-l border-border p-0.5 outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50",
                col === 0 && "border-l-0",
                monthOf(date) !== month && "bg-muted/40 text-muted-foreground",
                date === selectedDate && "ring-2 ring-inset ring-ring",
              )}
            >
              <span
                className={cn(
                  "flex size-6 items-center justify-center rounded-full text-xs",
                  isToday && "bg-primary font-semibold text-primary-foreground",
                )}
              >
                {dayNumber(date)}
              </span>
            </button>
            {shown.map((segment) => {
              const last = week[segment.startCol + segment.span - 1];
              return (
                <EventChip
                  key={segment.event.id}
                  segment={segment}
                  firstDate={date}
                  lastDate={last}
                  members={members}
                  timeZone={timeZone}
                  onOpen={onOpenEvent}
                />
              );
            })}
            {hidden[col] > 0 ? (
              <button
                type="button"
                aria-label={CALENDAR_COPY.moreEventsLabel(hidden[col], label)}
                onClick={() => onShowMore(date)}
                style={{ gridColumn: col + 1, gridRow: moreRow }}
                className="relative z-10 min-h-6 truncate rounded-md px-0.5 text-left text-[11px] font-medium text-muted-foreground outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {CALENDAR_COPY.moreEvents(hidden[col])}
              </button>
            ) : null}
          </Fragment>
        );
      })}
    </div>
  );
}
