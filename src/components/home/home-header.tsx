import { Button } from "@/components/ui/button";
import { dayTag, weekTag } from "@/lib/calendar/labels";
import { HOME_COPY, NAV_COPY } from "@/lib/copy";
import type { DateKey } from "@/lib/dates/all-day";

type HomeHeaderProps = {
  /** The viewer's local day, or null before the browser's time zone is known. */
  today: DateKey | null;
  /** Show the "Show all" button: a person is selected in the Pulse bar. */
  canShowAll: boolean;
  onShowAll: () => void;
};

/**
 * The date header (DESIGN.md, Layout): "WED, DEC 9" in sans 800 with the mono ISO week tag, and a
 * "Show all" button only while a person is selected. The h1 starts with a visually hidden "Home", so
 * it still names the screen. Until the time zone is known it shows "Home" alone, so no date from the
 * server's zone is ever drawn.
 */
export function HomeHeader({ today, canShowAll, onShowAll }: HomeHeaderProps) {
  return (
    <header className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <div className="flex min-w-0 items-baseline gap-3">
        <h1 className="text-xl font-extrabold break-words uppercase md:text-3xl">
          {today ? (
            <>
              <span className="sr-only">{`${NAV_COPY.home} `}</span>
              {dayTag(today)}
            </>
          ) : (
            NAV_COPY.home
          )}
        </h1>
        {today ? <span className="text-sm font-bold text-muted-foreground mono-figures">{weekTag(today)}</span> : null}
      </div>
      {canShowAll ? (
        <Button variant="outline" onClick={onShowAll}>
          {HOME_COPY.showAll}
        </Button>
      ) : null}
    </header>
  );
}
