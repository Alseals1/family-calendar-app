import { monthGrid, type MonthKey } from "@/lib/calendar/month-grid";
import { weekdayLabels } from "@/lib/calendar/labels";
import type { DateKey } from "@/lib/dates/all-day";
import type { WeekStartsOn } from "@/lib/dates/ranges";
import type { FilterMember } from "@/lib/events/scope-filter";
import type { CalendarEvent } from "@/lib/events/schema";
import { MonthWeekRow } from "./month-week-row";

type MonthViewProps = {
  month: MonthKey;
  /** The viewer's current local day. */
  today: DateKey;
  timeZone: string;
  weekStartsOn: WeekStartsOn;
  /** Events the viewer may see; the view draws all of them that fall in the grid. */
  events: CalendarEvent[];
  members: FilterMember[];
  /** Lanes of events per week row before "+N more". */
  maxLanes: number;
  selectedDate: DateKey | null;
  onSelectDate: (date: DateKey) => void;
  onOpenEvent: (eventKey: string) => void;
  onShowMore: (date: DateKey) => void;
};

/**
 * The month grid (CAL-2): a weekday header and one row per week, with events as chips and bars. A
 * ruled sheet (DESIGN.md): hairline rules between the days, no boxes.
 */
export function MonthView({ month, weekStartsOn, ...row }: MonthViewProps) {
  return (
    <div className="overflow-hidden border-b border-border">
      <div aria-hidden="true" className="grid grid-cols-7 text-center text-xs font-medium text-muted-foreground">
        {weekdayLabels(weekStartsOn).map((label) => (
          <div key={label} className="py-1.5">
            {label}
          </div>
        ))}
      </div>
      {monthGrid(month, weekStartsOn).map((week) => (
        <MonthWeekRow key={week[0]} week={week} month={month} {...row} />
      ))}
    </div>
  );
}
