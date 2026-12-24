"use client";

import { Plus } from "lucide-react";
import { useRef, useState, type ReactNode } from "react";
import { OverlapNotice } from "@/components/calendar/overlap-notice";
import { EventDialogs } from "@/components/events/event-dialogs";
import { useBrowserTimeZone } from "@/components/events/use-browser-time-zone";
import { useEventDialogs } from "@/components/events/use-event-dialogs";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { FeedAutoRefresh } from "@/components/feeds/feed-auto-refresh";
import { localDateKey } from "@/lib/calendar/month-grid";
import { findOverlaps } from "@/lib/calendar/overlaps";
import { rangeDays } from "@/lib/calendar/week";
import { EVENT_COPY, NAV_COPY } from "@/lib/copy";
import { HOME_UPCOMING_DAYS } from "@/lib/dates/ranges";
import type { AssignableMember } from "@/lib/events/members";
import type { CalendarEvent } from "@/lib/events/schema";
import { applyScope } from "@/lib/events/scope-filter";
import { HomeDate } from "./home-date";
import { HomeSchedule } from "./home-schedule";

type HomeScreenProps = {
  events: CalendarEvent[];
  members: AssignableMember[];
  userId: string;
  /** The family members row, rendered on the server so it is there before the page hydrates. */
  membersRow: ReactNode;
};

/**
 * The Home screen: the header with "New event", the members row, today and the next 7 days, and
 * the event dialogs. "Today" is the browser's, so the schedule renders once the time zone is known.
 */
export function HomeScreen({ events, members, userId, membersRow }: HomeScreenProps) {
  const timeZone = useBrowserTimeZone();
  const dialogs = useEventDialogs();
  const scheduleHeading = useRef<HTMLHeadingElement>(null);
  // When a dialog opened: the defaults for a new event are "now", so take it at open, not at render.
  const [openedAt, setOpenedAt] = useState(() => new Date());
  // Second line of defence: another adult's private event is never drawn, whatever the server sent.
  const visible = applyScope(events, "all", userId);
  const today = timeZone ? localDateKey(new Date(), timeZone) : null;

  // Today and the next 7 days, the days the schedule lists. Only what is drawn is compared.
  const overlaps = timeZone && today ? findOverlaps(visible, members, rangeDays(today, 1 + HOME_UPCOMING_DAYS), timeZone) : [];

  const openCreate = () => {
    if (!today) return;
    setOpenedAt(new Date());
    dialogs.openCreate(today);
  };
  const openEdit = (eventKey: string) => {
    setOpenedAt(new Date());
    dialogs.openEdit(eventKey);
  };

  return (
    <>
      <PageHeader
        title={NAV_COPY.home}
        actions={
          <Button onClick={openCreate}>
            <Plus aria-hidden="true" className="size-4" />
            {EVENT_COPY.newEventButton}
          </Button>
        }
      />
      {membersRow}
      {timeZone && today ? (
        <>
          <HomeDate dateKey={today} />
          <OverlapNotice
            overlaps={overlaps}
            members={members}
            timeZone={timeZone}
            onOpenEvent={dialogs.openDetails}
            headingRef={scheduleHeading}
          />
          <HomeSchedule
            today={today}
            timeZone={timeZone}
            events={visible}
            members={members}
            onOpenEvent={dialogs.openDetails}
            onAdd={openCreate}
            headingRef={scheduleHeading}
          />
          <EventDialogs
            dialogs={dialogs}
            events={visible}
            members={members}
            userId={userId}
            scope="my"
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
