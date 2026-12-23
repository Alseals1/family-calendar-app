"use client";

import { useEffect, useState } from "react";
import { useBrowserTimeZone } from "@/components/events/use-browser-time-zone";
import { HomeDate } from "@/components/home/home-date";
import { PulseBar } from "@/components/home/pulse-bar";
import { Button } from "@/components/ui/button";
import { homeSchedule } from "@/lib/calendar/home";
import { localDateKey } from "@/lib/calendar/month-grid";
import { pulseColumns } from "@/lib/calendar/pulse";
import { DISPLAY_COPY } from "@/lib/copy";
import { formatClock } from "@/lib/display/link-times";
import { DisplayFooter } from "./display-footer";
import { DisplayMessage } from "./display-message";
import { DisplayRootSize } from "./display-root-size";
import { displayRows } from "./display-rows";
import { DisplayToday } from "./display-today";
import { DisplayUnavailable } from "./display-unavailable";
import { DisplayUpcoming } from "./display-upcoming";
import { useDisplaySnapshot } from "./use-display-snapshot";
import { useMinuteClock } from "./use-minute-clock";

/** A highlight someone left on goes away by itself. */
const HIGHLIGHT_MS = 30_000;

/**
 * The wall display (T34, D-31): today and the next 7 days of Family events, read-only, for a tablet
 * in the kitchen. "Today" is the tablet's, so the schedule renders once its time zone is known.
 */
export function DisplayScreen({ token }: { token: string }) {
  const timeZone = useBrowserTimeZone();
  const now = useMinuteClock();
  const { data, updatedAt, failed, unavailable } = useDisplaySnapshot(token, timeZone);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  useEffect(() => {
    if (selectedId === null) return;
    const timer = setTimeout(() => setSelectedId(null), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [selectedId]);

  if (unavailable) return <DisplayUnavailable />;
  if (!timeZone || !data || !updatedAt) {
    return <DisplayMessage>{failed ? DISPLAY_COPY.loadFailed : DISPLAY_COPY.loading}</DisplayMessage>;
  }

  const today = localDateKey(now, timeZone);
  const schedule = homeSchedule(data.events, today, timeZone);
  const rows = displayRows(data.members, timeZone, selectedId);

  return (
    <main className="flex min-h-dvh flex-col gap-3 p-4 lg:landscape:h-dvh lg:landscape:overflow-hidden">
      <DisplayRootSize />
      <h1 className="sr-only">{DISPLAY_COPY.title}</h1>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <HomeDate dateKey={today} />
        <div className="flex items-center gap-4">
          {selectedId !== null ? (
            <Button variant="outline" onClick={() => setSelectedId(null)}>
              {DISPLAY_COPY.showAll}
            </Button>
          ) : null}
          <p className="text-2xl font-semibold mono-figures lg:text-3xl">{formatClock(now, timeZone)}</p>
        </div>
      </div>
      <PulseBar
        columns={pulseColumns(schedule.today, data.members)}
        selectedId={selectedId}
        onSelect={setSelectedId}
        compact
      />
      <div className="grid flex-1 content-start gap-6 lg:landscape:min-h-0 lg:landscape:grid-cols-[55fr_45fr] lg:landscape:grid-rows-1 lg:landscape:content-stretch">
        <DisplayToday events={schedule.today} now={now} rows={rows} />
        <DisplayUpcoming days={schedule.upcoming} now={now} rows={rows} />
      </div>
      <DisplayFooter updatedAt={updatedAt} offline={failed} now={now} timeZone={timeZone} />
    </main>
  );
}
