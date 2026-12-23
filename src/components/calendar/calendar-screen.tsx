"use client";

import { Plus } from "lucide-react";
import { usePathname, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { EventDialogs } from "@/components/events/event-dialogs";
import { useBrowserTimeZone } from "@/components/events/use-browser-time-zone";
import { useEventDialogs } from "@/components/events/use-event-dialogs";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { FeedAutoRefresh } from "@/components/feeds/feed-auto-refresh";
import { localDateKey, monthOf, newEventDate, type MonthKey } from "@/lib/calendar/month-grid";
import { findOverlaps } from "@/lib/calendar/overlaps";
import { filtersHref, parseMemberIds, parseScope, withFilters, type CalendarFilters } from "@/lib/calendar/filters";
import { switchTargets, toolbarNav, viewCookie, type CalendarView, type ToolbarNav } from "@/lib/calendar/view";
import { newEventDateInDays, rangeDays, weekDays } from "@/lib/calendar/week";
import { EVENT_COPY, NAV_COPY } from "@/lib/copy";
import type { DateKey } from "@/lib/dates/all-day";
import { AGENDA_DAYS, type WeekStartsOn } from "@/lib/dates/ranges";
import type { AssignableMember } from "@/lib/events/members";
import type { CalendarEvent } from "@/lib/events/schema";
import { applyScope, shownEvents } from "@/lib/events/scope-filter";
import { CalendarBody } from "./calendar-body";
import { DayEventsDialog } from "./day-events-dialog";
import { MemberFilter } from "./member-filter";
import { OverlapNotice } from "./overlap-notice";
import { ScopeSwitcher } from "./scope-switcher";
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

/** The toolbar links with the scope and member filter added, so they survive a change of period. */
function navWithFilters(nav: ToolbarNav, filters: CalendarFilters): ToolbarNav {
  return {
    ...nav,
    previous: { ...nav.previous, href: withFilters(nav.previous.href, filters) },
    next: { ...nav.next, href: withFilters(nav.next.href, filters) },
    todayHref: withFilters(nav.todayHref, filters),
  };
}

function withFiltersEach(targets: Record<CalendarView, string>, filters: CalendarFilters): Record<CalendarView, string> {
  return {
    month: withFilters(targets.month, filters),
    week: withFilters(targets.week, filters),
    agenda: withFilters(targets.agenda, filters),
  };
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
  const scheduleHeading = useRef<HTMLHeadingElement>(null);
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [selectedDate, setSelectedDate] = useState<DateKey | null>(null);
  // When a dialog opened: the defaults for a new event are "now", so take it at open, not at render.
  const [openedAt, setOpenedAt] = useState(() => new Date());
  // Second line of defence: another adult's private event is never drawn, whatever the server sent.
  const visible = applyScope(events, "all", userId);
  // Scope and members live in the URL (?scope=, ?members=) and nothing is persisted. The rows are
  // already limited by RLS, so filtering them here needs no server round trip.
  const filters: CalendarFilters = {
    scope: parseScope(searchParams.get("scope")),
    memberIds: parseMemberIds(searchParams.get("members"), members),
  };
  const shown = shownEvents(events, filters, members, userId);
  const setFilters = (next: CalendarFilters) => {
    window.history.replaceState(null, "", filtersHref(pathname, new URLSearchParams(window.location.search), next));
  };

  // Remember the view, so a typed URL counts too and /calendar opens it next time.
  useEffect(() => {
    document.cookie = viewCookie(view, window.location.protocol === "https:");
  }, [view]);

  const today = timeZone ? localDateKey(new Date(), timeZone) : null;
  const shownMonth = month ?? (today ? monthOf(today) : null);
  // The first shown day: the 1st of the month, or the URL's day (else today) for a week or agenda.
  const anchor = view === "month" ? (shownMonth ? `${shownMonth}-01` : null) : (date ?? today);

  // The warning covers week and agenda only, and only the events drawn (`shown`), so it never names
  // one the filter hides. It waits for the time zone, like the views.
  const overlaps =
    timeZone && anchor && view !== "month"
      ? findOverlaps(shown, members, shownDays(view, anchor, weekStartsOn), timeZone)
      : [];

  const openCreate = (day?: DateKey) => {
    setOpenedAt(new Date());
    dialogs.openCreate(day);
  };
  const openEdit = (eventKey: string) => {
    setOpenedAt(new Date());
    dialogs.openEdit(eventKey);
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
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="sm:flex-1">
              <ViewSwitcher
                view={view}
                targets={withFiltersEach(
                  switchTargets({ view, month: monthOf(anchor), anchor, selected: selectedDate, today }),
                  filters,
                )}
              />
            </div>
            <div className="sm:flex-1">
              <ScopeSwitcher scope={filters.scope} onChange={(scope) => setFilters({ ...filters, scope })} />
            </div>
          </div>
          <MemberFilter members={members} value={filters.memberIds} onChange={(memberIds) => setFilters({ ...filters, memberIds })} />
          <CalendarToolbar
            nav={navWithFilters(toolbarNav({ view, month: monthOf(anchor), anchor, weekStartsOn }), filters)}
            onToday={() => setSelectedDate(null)}
            headingRef={scheduleHeading}
          />
          <OverlapNotice
            overlaps={overlaps}
            members={members}
            timeZone={timeZone}
            onOpenEvent={dialogs.openDetails}
            headingRef={scheduleHeading}
          />
          <CalendarBody
            view={view}
            anchor={anchor}
            today={today}
            timeZone={timeZone}
            weekStartsOn={weekStartsOn}
            events={shown}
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
            events={shown}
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
            scope={filters.scope}
            timeZone={timeZone}
            openedAt={openedAt}
            onOpenEdit={openEdit}
          />
        </>
      ) : null}
      <FeedAutoRefresh />
    </>
  );
}
