"use client";

import { Plus } from "lucide-react";
import { useState } from "react";
import { EventDialogs } from "@/components/events/event-dialogs";
import { useBrowserTimeZone } from "@/components/events/use-browser-time-zone";
import { useEventDialogs } from "@/components/events/use-event-dialogs";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { localDateKey, monthOf, newEventDate, type MonthKey } from "@/lib/calendar/month-grid";
import { MONTH_MAX_LANES } from "@/lib/calendar/month-layout";
import { EVENT_COPY, NAV_COPY } from "@/lib/copy";
import type { DateKey } from "@/lib/dates/all-day";
import type { WeekStartsOn } from "@/lib/dates/ranges";
import type { AssignableMember } from "@/lib/events/members";
import type { CalendarEvent } from "@/lib/events/schema";
import { applyScope } from "@/lib/events/scope-filter";
import { DayEventsDialog } from "./day-events-dialog";
import { MonthView } from "./month-view";
import { CalendarToolbar } from "./toolbar";
import { useWideScreen } from "./use-wide-screen";

type CalendarScreenProps = {
  /** The month the URL names, or `null` for the viewer's current local month. */
  month: MonthKey | null;
  weekStartsOn: WeekStartsOn;
  events: CalendarEvent[];
  members: AssignableMember[];
  userId: string;
};

/**
 * The calendar page: the header with "New event", the month toolbar and grid, and the event dialogs.
 * The grid depends on the browser's time zone, so it renders only once that is known.
 */
export function CalendarScreen({ month, weekStartsOn, events, members, userId }: CalendarScreenProps) {
  const timeZone = useBrowserTimeZone();
  const wide = useWideScreen();
  const dialogs = useEventDialogs();
  const [selectedDate, setSelectedDate] = useState<DateKey | null>(null);
  // When a dialog opened: the defaults for a new event are "now", so take it at open, not at render.
  const [openedAt, setOpenedAt] = useState(() => new Date());
  // Second line of defence: another adult's private event is never drawn, whatever the server sent.
  const visible = applyScope(events, "all", userId);

  const today = timeZone ? localDateKey(new Date(), timeZone) : null;
  const shown = month ?? (today ? monthOf(today) : null);

  const openCreate = (date?: DateKey) => {
    setOpenedAt(new Date());
    dialogs.openCreate(date);
  };
  const openEdit = (eventId: string) => {
    setOpenedAt(new Date());
    dialogs.openEdit(eventId);
  };

  return (
    <>
      <PageHeader
        title={NAV_COPY.calendar}
        actions={
          <Button
            onClick={() => {
              if (today && shown) openCreate(newEventDate({ selected: selectedDate, today, month: shown }));
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            {EVENT_COPY.newEventButton}
          </Button>
        }
      />
      {timeZone && today && shown ? (
        <>
          <CalendarToolbar month={shown} onToday={() => setSelectedDate(null)} />
          <MonthView
            month={shown}
            today={today}
            timeZone={timeZone}
            weekStartsOn={weekStartsOn}
            events={visible}
            members={members}
            maxLanes={wide ? MONTH_MAX_LANES.wide : MONTH_MAX_LANES.narrow}
            selectedDate={selectedDate}
            onSelectDate={(date) => {
              setSelectedDate(date);
              openCreate(date);
            }}
            onOpenEvent={dialogs.openDetails}
            onShowMore={dialogs.openDay}
          />
          <DayEventsDialog
            date={dialogs.state.kind === "day" ? dialogs.state.date : null}
            events={visible}
            members={members}
            timeZone={timeZone}
            onOpenEvent={dialogs.openDetails}
            onClose={dialogs.close}
          />
          <EventDialogs
            dialogs={dialogs}
            events={visible}
            members={members}
            userId={userId}
            timeZone={timeZone}
            openedAt={openedAt}
            onOpenEdit={openEdit}
          />
        </>
      ) : null}
    </>
  );
}
