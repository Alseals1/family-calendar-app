import { layoutWeek } from "@/lib/calendar/month-layout";
import type { DateKey } from "@/lib/dates/all-day";
import type { FilterMember } from "@/lib/events/scope-filter";
import type { CalendarEvent } from "@/lib/events/schema";
import { EventChip } from "./event-chip";
import { WEEK_GRID_COLUMNS } from "./week-columns";

type WeekAllDayStripProps = {
  week: DateKey[];
  /** All-day events and events that cover more than one day. */
  events: CalendarEvent[];
  members: FilterMember[];
  timeZone: string;
  onOpenEvent: (eventKey: string) => void;
};

/** The all-day strip above the time grid: the same bars as the month view, every lane shown. */
export function WeekAllDayStrip({ week, events, members, timeZone, onOpenEvent }: WeekAllDayStripProps) {
  const segments = layoutWeek(week, events, timeZone);
  if (segments.length === 0) return null;
  return (
    <div className="grid border-b border-border py-0.5" style={{ gridTemplateColumns: WEEK_GRID_COLUMNS }}>
      {/* The chips share one 7-column grid, placed in the columns after the gutter. */}
      <div className="col-start-2 -col-end-1 grid grid-cols-7">
        {segments.map((segment) => (
          <EventChip
            key={segment.event.key}
            segment={segment}
            firstDate={week[segment.startCol]}
            lastDate={week[segment.startCol + segment.span - 1]}
            members={members}
            timeZone={timeZone}
            onOpen={onOpenEvent}
          />
        ))}
      </div>
    </div>
  );
}
