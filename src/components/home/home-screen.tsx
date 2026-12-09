"use client";

import { useRef, useState } from "react";
import { EventDialogs } from "@/components/events/event-dialogs";
import { useBrowserTimeZone } from "@/components/events/use-browser-time-zone";
import { useEventDialogs } from "@/components/events/use-event-dialogs";
import { useRegisterNewEvent } from "@/components/layout/new-event-context";
import { localDateKey } from "@/lib/calendar/month-grid";
import { pulseColumns } from "@/lib/calendar/pulse";
import type { AssignableMember } from "@/lib/events/members";
import type { CalendarEvent } from "@/lib/events/schema";
import { applyScope } from "@/lib/events/scope-filter";
import { HomeHeader } from "./home-header";
import { HomeSchedule } from "./home-schedule";
import { NewEventPill } from "./new-event-pill";
import { PulseBar } from "./pulse-bar";
import { useNow } from "./use-now";

type HomeScreenProps = {
  events: CalendarEvent[];
  members: AssignableMember[];
  userId: string;
};

/**
 * The Home screen (DESIGN.md, Layout): the date header, the Family Pulse bar, today as a timetable
 * and the next 7 days, the phone's + Event pill and the event dialogs. "Today" and the time are the
 * browser's, so everything below the header renders once the time zone and the clock are known.
 * The sidebar's New event button (desktop) opens the same dialog through `useRegisterNewEvent`.
 */
export function HomeScreen({ events, members, userId }: HomeScreenProps) {
  const timeZone = useBrowserTimeZone();
  const now = useNow();
  const dialogs = useEventDialogs();
  const [selected, setSelected] = useState<string | null>(null);
  const pulseRef = useRef<HTMLDivElement>(null);
  // When a dialog opened: the defaults for a new event are "now", so take it at open, not at render.
  const [openedAt, setOpenedAt] = useState(() => new Date());
  // Second line of defence: another adult's private event is never drawn or counted, whatever the server sent.
  const visible = applyScope(events, "all", userId);
  const today = timeZone && now ? localDateKey(now, timeZone) : null;

  const openCreate = () => {
    if (!timeZone) return;
    const opened = new Date();
    setOpenedAt(opened);
    dialogs.openCreate(localDateKey(opened, timeZone));
  };
  useRegisterNewEvent(openCreate);
  const openEdit = (eventKey: string) => {
    setOpenedAt(new Date());
    dialogs.openEdit(eventKey);
  };

  /** "Show all": clear the selection and hand focus back to the column that was selected. */
  const showAll = () => {
    const key = selected;
    setSelected(null);
    if (key) pulseRef.current?.querySelector<HTMLElement>(`[data-pulse-key="${CSS.escape(key)}"]`)?.focus();
  };

  return (
    <>
      <HomeHeader today={today} canShowAll={selected !== null} onShowAll={showAll} />
      {timeZone && now && today ? (
        <>
          <div ref={pulseRef}>
            <PulseBar
              columns={pulseColumns(visible, members, userId, today, timeZone)}
              selected={selected}
              onSelect={setSelected}
            />
          </div>
          <HomeSchedule
            today={today}
            now={now}
            timeZone={timeZone}
            events={visible}
            members={members}
            selected={selected}
            onOpenEvent={dialogs.openDetails}
          />
          <NewEventPill onClick={openCreate} />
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
    </>
  );
}
