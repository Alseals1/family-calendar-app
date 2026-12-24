import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import type { RefObject } from "react";
import { buttonVariants } from "@/components/ui/button";
import type { ToolbarNav } from "@/lib/calendar/view";
import { CALENDAR_COPY } from "@/lib/copy";
import { cn } from "@/lib/utils";

type CalendarToolbarProps = {
  nav: ToolbarNav;
  onToday: () => void;
  /** Lets the screen move focus to the period title. */
  headingRef?: RefObject<HTMLHeadingElement | null>;
};

const iconLink = cn(buttonVariants({ variant: "outline" }), "w-11 px-0");

/**
 * The shown period (month, week or 30 days) with previous, next and Today links. The server loads what
 * the URL names. The period title heads the calendar (sans 800, no rule).
 */
export function CalendarToolbar({ nav, onToday, headingRef }: CalendarToolbarProps) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-x-2 gap-y-3">
      <h2 ref={headingRef} tabIndex={-1} aria-live="polite" className="min-w-0 text-lg font-extrabold sm:text-xl md:text-2xl">
        {nav.title}
      </h2>
      <nav className="flex items-center gap-2">
        <Link href={nav.previous.href} aria-label={nav.previous.label} className={iconLink}>
          <ChevronLeft aria-hidden="true" className="size-4" />
        </Link>
        <Link href={nav.todayHref} onClick={onToday} className={buttonVariants({ variant: "outline" })}>
          {CALENDAR_COPY.today}
        </Link>
        <Link href={nav.next.href} aria-label={nav.next.label} className={iconLink}>
          <ChevronRight aria-hidden="true" className="size-4" />
        </Link>
      </nav>
    </div>
  );
}
