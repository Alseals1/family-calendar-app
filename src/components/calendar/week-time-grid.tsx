"use client";

import { useEffect, useRef } from "react";
import { CalendarArrowDown, Lock, Repeat } from "lucide-react";
import { hourLabel } from "@/lib/calendar/labels";
import { HOUR_HEIGHT, initialScrollHour, layoutDay, type TimedBlock } from "@/lib/calendar/day-layout";
import { readableTextColor } from "@/lib/colors/contrast";
import { CALENDAR_COPY } from "@/lib/copy";
import type { DateKey } from "@/lib/dates/all-day";
import { eventColor } from "@/lib/events/color";
import { eventLabelParts, formatEventTime } from "@/lib/events/format";
import { isOwnPrivateMark } from "@/lib/events/privacy-mark";
import type { FilterMember } from "@/lib/events/scope-filter";
import type { CalendarEvent } from "@/lib/events/schema";
import { CANCELLED_CHIP_CLASS, CancelledContent } from "./event-chip";
import { cn } from "@/lib/utils";
import { WEEK_GRID_COLUMNS } from "./week-columns";

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);
const DAY_MINUTES = 1440;
const percent = (value: number) => `${(value / DAY_MINUTES) * 100}%`;

type WeekTimeGridProps = {
  week: DateKey[];
  /** Timed events that stay within one day. */
  events: CalendarEvent[];
  members: FilterMember[];
  timeZone: string;
  onOpenEvent: (eventKey: string) => void;
};

/**
 * One timed event on the grid, filled with its color (CAL-6). The viewer's own private event shows a
 * lock after its title and ends its name with the private label (D-28); there is no hatch, because
 * the text sits on the member fill and must keep 4.5:1.
 */
function Block({
  block,
  members,
  timeZone,
  onOpenEvent,
}: { block: TimedBlock } & Pick<WeekTimeGridProps, "members" | "timeZone" | "onOpenEvent">) {
  const { event, startMinutes, endMinutes, column, columns } = block;
  const background = eventColor(event, members);
  const fill = event.isCancelled ? {} : { backgroundColor: background, color: readableTextColor(background) };
  return (
    <button
      type="button"
      onClick={() => onOpenEvent(event.key)}
      aria-label={CALENDAR_COPY.eventLabel(event.title, formatEventTime(event, timeZone), eventLabelParts(event))}
      style={{
        top: percent(startMinutes),
        height: percent(endMinutes - startMinutes),
        left: `${(column / columns) * 100}%`,
        width: `${100 / columns}%`,
        ...fill,
      }}
      className={cn(
        "absolute z-10 overflow-hidden rounded-control border border-background px-1.5 py-0.5 text-left leading-tight text-xs font-medium focus-ring",
        event.isCancelled && CANCELLED_CHIP_CLASS,
      )}
    >
      {event.isCancelled ? <CancelledContent title={event.title} color={background} /> : event.title}
      {isOwnPrivateMark(event) ? <Lock aria-hidden="true" className="ml-1 inline size-4 align-text-bottom" /> : null}
      {event.repeat && !event.isCancelled ? (
        <Repeat aria-hidden="true" className="ml-1 inline size-4 align-text-bottom" />
      ) : null}
      {event.feedId ? <CalendarArrowDown aria-hidden="true" className="ml-1 inline size-4 align-text-bottom" /> : null}
    </button>
  );
}

/** The 24-hour grid: hour labels and 7 day columns. It scrolls inside itself to 7 AM, or an earlier event. */
export function WeekTimeGrid({ week, events, members, timeZone, onOpenEvent }: WeekTimeGridProps) {
  const scroller = useRef<HTMLDivElement>(null);
  const blocksPerDay = week.map((date) => layoutDay(events, date, timeZone));
  const scrollHour = initialScrollHour(blocksPerDay);
  // A string, so a re-render that builds a new `week` array does not scroll the grid back.
  const weekStart = week[0];

  useEffect(() => {
    const element = scroller.current;
    if (element) element.scrollTop = (scrollHour / HOURS.length) * element.scrollHeight;
  }, [scrollHour, weekStart]);

  return (
    <div ref={scroller} className="max-h-[60vh] overflow-y-auto [scrollbar-gutter:stable]">
      <div className="grid" style={{ gridTemplateColumns: WEEK_GRID_COLUMNS }}>
        <div aria-hidden="true">
          {HOURS.map((hour) => (
            <div key={hour} style={{ height: HOUR_HEIGHT }} className="pr-1 text-right text-xs text-muted-foreground mono-figures">
              {hourLabel(hour)}
            </div>
          ))}
        </div>
        {week.map((date, col) => (
          <div
            key={date}
            data-day-column={date}
            style={{ height: `calc(${HOUR_HEIGHT} * ${HOURS.length})` }}
            className="relative border-l border-border"
          >
            {HOURS.map((hour) => (
              <div
                key={hour}
                aria-hidden="true"
                style={{ height: HOUR_HEIGHT }}
                className={hour === 0 ? "" : "border-t border-border"}
              />
            ))}
            {blocksPerDay[col].map((block) => (
              <Block key={block.event.key} block={block} members={members} timeZone={timeZone} onOpenEvent={onOpenEvent} />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
