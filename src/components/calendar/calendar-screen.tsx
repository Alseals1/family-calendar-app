"use client";

import { Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { EventDialogs } from "@/components/events/event-dialogs";
import { useBrowserTimeZone } from "@/components/events/use-browser-time-zone";
import { useEventDialogs } from "@/components/events/use-event-dialogs";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { localDateKey, monthOf, newEventDate, type MonthKey } from "@/lib/calendar/month-grid";
import { switchTargets, toolbarNav, viewCookie, type CalendarView } from "@/lib/calendar/view";
import { newEventDateInDays, rangeDays, weekDays } from "@/lib/calendar/week";
import { EVENT_COPY, NAV_COPY } from "@/lib/copy";
import type { DateKey } from "@/lib/dates/all-day";
import { AGENDA_DAYS, type WeekStartsOn } from "@/lib/dates/ranges";
import type { AssignableMember } from "@/lib/events/members";
import type { CalendarEvent } from "@/lib/events/schema";
import { applyScope } from "@/lib/events/scope-filter";
import { CalendarBody } from "./calendar-body";
import { DayEventsDialog } from "./day-events-dialog";
import { CalendarToolbar } from "./toolbar";
import { useWideScreen } from "./use-wide-screen";
import { ViewSwitcher } from "./view-switcher";

type CalendarScreenProps = {
  view: CalendarView;
  /** The month the URL names, or `null` for the viewer's current local month. */
  month: MonthKey | null;
  /** The day the URL names for a week or agenda, or `null` for the viewer's local today. */
  date: DateKey | null;
  weekStartsOn: WeekStartsOn;
  events: CalendarEvent[];
  members: AssignableMember[];
  userId: string;
};

/** The days a week or agenda shows, from its first day (`anchor`). */
function shownDays(view: CalendarView, anchor: DateKey, weekStartsOn: WeekStartsOn): DateKey[] {
  return view === "week" ? weekDays(anchor, weekStartsOn) : rangeDays(anchor, AGENDA_DAYS);
}

/**
 * The calendar page: the header with "New event", the view switcher and toolbar, the month, week or
 * agenda, and the event dialogs. The views depend on the browser's time zone, so they render only
 * once that is known.
 */
export function CalendarScreen({ view, month, date, weekStartsOn, events, members, userId }: CalendarScreenProps) {
  const timeZone = useBrowserTimeZone();
  const wide = useWideScreen();
  const dialogs = useEventDialogs();
  const [selectedDate, setSelectedDate] = useState<DateKey | null>(null);
  // When a dialog opened: the defaults for a new event are "now", so take it at open, not at render.
  const [openedAt, setOpenedAt] = useState(() => new Date());
  // Second line of defence: another adult's private event is never drawn, whatever the server sent.
  const visible = applyScope(events, "all", userId);

  // Remember the view, so a typed URL counts too and /calendar opens it next time.
  useEffect(() => {
    document.cookie = viewCookie(view, window.location.protocol === "https:");
  }, [view]);

  const today = timeZone ? localDateKey(new Date(), timeZone) : null;
  const shownMonth = month ?? (today ? monthOf(today) : null);
  // The first shown day: the 1st of the month, or the URL's day (else today) for a week or agenda.
  const anchor = view === "month" ? (shownMonth ? `${shownMonth}-01` : null) : (date ?? today);

  const openCreate = (day?: DateKey) => {
    setOpenedAt(new Date());
    dialogs.openCreate(day);
  };
  const openEdit = (eventId: string) => {
    setOpenedAt(new Date());
    dialogs.openEdit(eventId);
  };
  const newEventDay = (now: DateKey, shown: DateKey) =>
    view === "month"
      ? newEventDate({ selected: selectedDate, today: now, month: monthOf(shown) })
      : newEventDateInDays({ selected: selectedDate, today: now, days: shownDays(view, shown, weekStartsOn) });

  return (
    <>
      <PageHeader
        title={NAV_COPY.calendar}
        actions={
          <Button
            onClick={() => {
              if (today && anchor) openCreate(newEventDay(today, anchor));
            }}
          >
            <Plus aria-hidden="true" className="size-4" />
            {EVENT_COPY.newEventButton}
          </Button>
        }
      />
      {timeZone && today && anchor ? (
        <>
          <ViewSwitcher
            view={view}
            targets={switchTargets({ view, month: monthOf(anchor), anchor, selected: selectedDate, today })}
          />
          <CalendarToolbar
            nav={toolbarNav({ view, month: monthOf(anchor), anchor, weekStartsOn })}
            onToday={() => setSelectedDate(null)}
          />
          <CalendarBody
            view={view}
            anchor={anchor}
            today={today}
            timeZone={timeZone}
            weekStartsOn={weekStartsOn}
            events={visible}
            members={members}
            wide={wide}
            selectedDate={selectedDate}
            onSelectDate={(day) => {
              setSelectedDate(day);
              openCreate(day);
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
