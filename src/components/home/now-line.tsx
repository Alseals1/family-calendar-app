import { HOME_COPY } from "@/lib/copy";

/**
 * The now line (DESIGN.md, Layout): a mono time tag in the 72 px time column and a 2 px accent rule
 * across the list. It is a list item, so it sits among the rows. It says "Now, <time>" to assistive
 * technology and never animates: it moves when the minute changes.
 */
export function NowLine({ time }: { time: string }) {
  return (
    <li className="flex items-center gap-3">
      <span className="sr-only">{HOME_COPY.nowLabel(time)}</span>
      <span aria-hidden="true" className="w-18 shrink-0 text-right text-xs font-bold mono-figures">
        {time}
      </span>
      <span aria-hidden="true" className="h-0.5 flex-1 bg-primary" />
    </li>
  );
}
