"use client";

import Link from "next/link";
import { viewCookie, CALENDAR_VIEWS, type CalendarView } from "@/lib/calendar/view";
import { CALENDAR_COPY } from "@/lib/copy";
import { cn } from "@/lib/utils";

type ViewSwitcherProps = {
  view: CalendarView;
  /** The href of each view's link (see `switchTargets`). */
  targets: Record<CalendarView, string>;
};

/** Month, Week and Agenda links. Clicking one also remembers the view, so /calendar opens it next time. */
export function ViewSwitcher({ view, targets }: ViewSwitcherProps) {
  return (
    <nav aria-label={CALENDAR_COPY.viewSwitcherLabel} className="flex rounded-lg border border-border p-0.5">
      {CALENDAR_VIEWS.map((name) => (
        <Link
          key={name}
          href={targets[name]}
          aria-current={name === view ? "page" : undefined}
          onClick={() => {
            document.cookie = viewCookie(name, window.location.protocol === "https:");
          }}
          className={cn(
            "flex min-h-11 flex-1 items-center justify-center rounded-md px-4 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
            name === view ? "bg-primary text-primary-foreground" : "hover:bg-accent",
          )}
        >
          {CALENDAR_COPY.views[name]}
        </Link>
      ))}
    </nav>
  );
}
