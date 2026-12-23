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

/** All-day events kept above the scrolling part: with more, a 1280x800 tablet has no room for the next event. */
const PINNED_ALL_DAY = 2;

type DisplayTodayProps = { events: CalendarEvent[]; now: Date; rows: DisplayRows };

/**
 * Today on the wall: all-day events, what is over, the now line, and what is next. The column scrolls
 * to the now line, so the all-day events stay above the part that scrolls.
 */
export function DisplayToday({ events, now, rows }: DisplayTodayProps) {
  // The last event that is over stays above the line, so the line reads as "between" two events. Under
  // pinned all-day events, on a busy day, the column starts at the line instead, so what is next fits.
  const nowRef = useRef<HTMLDivElement>(null);
  const lineRef = useRef<HTMLDivElement>(null);
  const { allDay, past, upcoming } = splitAtNow(events, now);
  // A cancelled event must not take the place of one that is on.
  const byImportance = [...allDay.filter((event) => !event.isCancelled), ...allDay.filter((event) => event.isCancelled)];
  const pinned = byImportance.slice(0, PINNED_ALL_DAY);
  const moreAllDay = byImportance.slice(PINNED_ALL_DAY);
  return (
    <DisplayColumn
      title={HOME_COPY.todayHeading}
      tick={now.getTime()}
      followRef={nowRef}
      tightFollowRef={pinned.length > 0 ? lineRef : undefined}
      // With nothing left today, the rows above the line can use the space below it.
      fromTopRef={upcoming.length === 0 ? lineRef : undefined}
      pinned={pinned.length > 0 ? <EventList events={pinned} {...rows} compact /> : null}
      hiddenAbove={moreAllDay.length > 0 ? DISPLAY_COPY.moreAllDay(moreAllDay.length) : undefined}
    >
      {moreAllDay.length > 0 ? <EventList events={moreAllDay} {...rows} compact /> : null}
      {past.length > 1 ? <EventList events={past.slice(0, -1)} {...rows} /> : null}
      <div ref={nowRef} className="flex flex-col gap-2">
        {past.length > 0 ? <EventList events={past.slice(-1)} {...rows} /> : null}
        <div ref={lineRef}>
          <NowLine time={formatClock(now, rows.timeZone)} />
        </div>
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
