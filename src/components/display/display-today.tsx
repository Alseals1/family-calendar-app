"use client";

import { useRef } from "react";
import { EventList } from "@/components/calendar/event-list";
import { NowLine } from "@/components/home/now-line";
import { splitAtNow } from "@/lib/calendar/now-split";
import { DISPLAY_COPY, HOME_COPY } from "@/lib/copy";
import { formatClock } from "@/lib/display/link-times";
import type { CalendarEvent } from "@/lib/events/schema";
import { DisplayColumn } from "./display-column";
import type { DisplayRows } from "./display-rows";

type DisplayTodayProps = { events: CalendarEvent[]; now: Date; rows: DisplayRows };

/** Today on the wall: all-day events, what is over, the now line, and what is next. */
export function DisplayToday({ events, now, rows }: DisplayTodayProps) {
  // The last event that is over stays above the line, so the line reads as "between" two events.
  const nowRef = useRef<HTMLDivElement>(null);
  const { allDay, past, upcoming } = splitAtNow(events, now);
  return (
    <DisplayColumn title={HOME_COPY.todayHeading} tick={now.getTime()} followRef={nowRef}>
      {allDay.length > 0 ? <EventList events={allDay} {...rows} /> : null}
      {past.length > 1 ? <EventList events={past.slice(0, -1)} {...rows} /> : null}
      <div ref={nowRef} className="flex flex-col gap-2">
        {past.length > 0 ? <EventList events={past.slice(-1)} {...rows} /> : null}
        <NowLine time={formatClock(now, rows.timeZone)} />
      </div>
      {upcoming.length > 0 ? (
        <EventList events={upcoming} {...rows} />
      ) : (
        <p className="py-2 text-muted-foreground">
          {events.length > 0 ? DISPLAY_COPY.nothingElseToday : HOME_COPY.noEventsToday}
        </p>
      )}
    </DisplayColumn>
  );
}
