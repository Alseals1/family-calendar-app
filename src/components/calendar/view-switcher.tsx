"use client";

import Link from "next/link";
import { viewCookie, CALENDAR_VIEWS, type CalendarView } from "@/lib/calendar/view";
import { CALENDAR_COPY } from "@/lib/copy";
import { cn } from "@/lib/utils";
import { SEGMENT_CLASS, SEGMENT_IDLE_CLASS, SEGMENT_SELECTED_CLASS, SEGMENTED_GROUP_CLASS } from "@/components/ui/segmented";

type ViewSwitcherProps = {
  view: CalendarView;
  /** The href of each view's link (see `switchTargets`). */
  targets: Record<CalendarView, string>;
};

/** Month, Week and Agenda links. Clicking one also remembers the view, so /calendar opens it next time. */
export function ViewSwitcher({ view, targets }: ViewSwitcherProps) {
  return (
    <nav aria-label={CALENDAR_COPY.viewSwitcherLabel} className={SEGMENTED_GROUP_CLASS}>
      {CALENDAR_VIEWS.map((name) => (
        <Link
          key={name}
          href={targets[name]}
          aria-current={name === view ? "page" : undefined}
          onClick={() => {
            document.cookie = viewCookie(name, window.location.protocol === "https:");
          }}
          className={cn(
            SEGMENT_CLASS,
            name === view ? SEGMENT_SELECTED_CLASS : SEGMENT_IDLE_CLASS,
          )}
        >
          {CALENDAR_COPY.views[name]}
        </Link>
      ))}
    </nav>
  );
}
