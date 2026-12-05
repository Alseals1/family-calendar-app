"use client";

import { CALENDAR_SCOPES } from "@/lib/calendar/filters";
import { CALENDAR_COPY } from "@/lib/copy";
import type { CalendarScope } from "@/lib/events/defaults";
import { cn } from "@/lib/utils";
import { SEGMENT_CLASS, SEGMENT_IDLE_CLASS, SEGMENT_SELECTED_CLASS, SEGMENTED_GROUP_CLASS } from "@/components/ui/segmented";

type ScopeSwitcherProps = {
  scope: CalendarScope;
  onChange: (scope: CalendarScope) => void;
};

/** My Calendar, Family Calendar and All visible (CAL-4): a group of buttons, the current one pressed. */
export function ScopeSwitcher({ scope, onChange }: ScopeSwitcherProps) {
  return (
    <div role="group" aria-label={CALENDAR_COPY.scopeSwitcherLabel} className={SEGMENTED_GROUP_CLASS}>
      {CALENDAR_SCOPES.map((name) => (
        <button
          key={name}
          type="button"
          aria-pressed={name === scope}
          onClick={() => onChange(name)}
          className={cn(
            SEGMENT_CLASS,
            name === scope ? SEGMENT_SELECTED_CLASS : SEGMENT_IDLE_CLASS,
          )}
        >
          {CALENDAR_COPY.scopes[name]}
        </button>
      ))}
    </div>
  );
}
