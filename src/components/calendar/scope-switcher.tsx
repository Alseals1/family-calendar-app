"use client";

import { CALENDAR_SCOPES } from "@/lib/calendar/filters";
import { CALENDAR_COPY } from "@/lib/copy";
import type { CalendarScope } from "@/lib/events/defaults";
import { cn } from "@/lib/utils";

type ScopeSwitcherProps = {
  scope: CalendarScope;
  onChange: (scope: CalendarScope) => void;
};

/** My Calendar, Family Calendar and All visible (CAL-4): a group of buttons, the current one pressed. */
export function ScopeSwitcher({ scope, onChange }: ScopeSwitcherProps) {
  return (
    <div role="group" aria-label={CALENDAR_COPY.scopeSwitcherLabel} className="flex rounded-lg border border-border p-0.5">
      {CALENDAR_SCOPES.map((name) => (
        <button
          key={name}
          type="button"
          aria-pressed={name === scope}
          onClick={() => onChange(name)}
          className={cn(
            "flex min-h-11 flex-1 items-center justify-center rounded-md px-4 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50",
            name === scope ? "bg-primary text-primary-foreground" : "hover:bg-accent",
          )}
        >
          {CALENDAR_COPY.scopes[name]}
        </button>
      ))}
    </div>
  );
}
