import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { CALENDAR_PATH } from "@/lib/auth/redirects";
import { monthLabel } from "@/lib/calendar/labels";
import { addMonths, type MonthKey } from "@/lib/calendar/month-grid";
import { CALENDAR_COPY } from "@/lib/copy";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

type CalendarToolbarProps = { month: MonthKey; onToday: () => void };

const monthPath = (month: MonthKey) => `${CALENDAR_PATH}?month=${month}`;
const iconLink = cn(buttonVariants({ variant: "outline" }), "w-11 px-0");

/** The month name with previous, next and Today links. The server loads the month the URL names. */
export function CalendarToolbar({ month, onToday }: CalendarToolbarProps) {
  return (
    <div className="flex items-center justify-between gap-2">
      <h2 aria-live="polite" className="min-w-0 truncate text-lg font-semibold">
        {monthLabel(month)}
      </h2>
      <nav className="flex items-center gap-2">
        <Link href={monthPath(addMonths(month, -1))} aria-label={CALENDAR_COPY.previousMonth} className={iconLink}>
          <ChevronLeft aria-hidden="true" className="size-4" />
        </Link>
        <Link href={CALENDAR_PATH} onClick={onToday} className={buttonVariants({ variant: "outline" })}>
          {CALENDAR_COPY.today}
        </Link>
        <Link href={monthPath(addMonths(month, 1))} aria-label={CALENDAR_COPY.nextMonth} className={iconLink}>
          <ChevronRight aria-hidden="true" className="size-4" />
        </Link>
      </nav>
    </div>
  );
}
