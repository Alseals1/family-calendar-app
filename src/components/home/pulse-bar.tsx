import { Check } from "lucide-react";
import { useId } from "react";
import type { PulseColumn } from "@/lib/calendar/pulse";
import { HOME_COPY } from "@/lib/copy";
import { cn } from "@/lib/utils";

type PulseBarProps = {
  columns: PulseColumn[];
  /** The selected column's key, or null when everyone is shown. */
  selected: string | null;
  onSelect: (key: string | null) => void;
};

/**
 * The Family Pulse bar (DESIGN.md, Components): one toggle column per member plus Family, each with
 * a color cap, the name and today's count in mono figures. The viewer's column says "You". The
 * selected column is never marked by color alone: `aria-pressed`, a check in place of the dot, a
 * taller cap and a rule at the bottom. With more columns than fit, the bar scrolls inside itself.
 */
export function PulseBar({ columns, selected, onSelect }: PulseBarProps) {
  const headingId = useId();
  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className="sr-only">
        {HOME_COPY.membersHeading}
      </h2>
      <ul className="flex overflow-x-auto rounded-control border border-border bg-surface">
        {columns.map((column) => {
          const isSelected = column.key === selected;
          return (
            <li key={column.key} className="min-w-20 flex-1 border-r border-border last:border-r-0">
              <button
                type="button"
                data-pulse-key={column.key}
                aria-pressed={isSelected}
                aria-label={HOME_COPY.pulseCount(column.name, column.count, column.isYou)}
                onClick={() => onSelect(isSelected ? null : column.key)}
                className={cn(
                  "relative flex h-16 w-full flex-col items-start justify-center gap-0.5 px-3 pt-1 text-left transition-colors duration-(--duration-fast) hover:bg-accent focus-ring-inset",
                  isSelected && "bg-accent after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:bg-primary",
                )}
              >
                <span
                  aria-hidden="true"
                  style={{ backgroundColor: column.color }}
                  className={cn("absolute inset-x-0 top-0", isSelected ? "h-1.5" : "h-1")}
                />
                <span className="flex max-w-full items-center gap-1.5 text-xs font-bold">
                  {isSelected ? (
                    <Check aria-hidden="true" data-check="" className="size-3.5 shrink-0" />
                  ) : (
                    <span aria-hidden="true" style={{ backgroundColor: column.color }} className="size-2.5 shrink-0 rounded-full" />
                  )}
                  <span className="truncate">{column.name}</span>
                </span>
                {/* Spaces between the texts, and "You" before the count in the DOM, so the visible text reads
                    "Pat You 3" and the button's name ("Pat, you, 3 events today") contains it (WCAG 2.5.3).
                    `flex-row-reverse` draws the count first. */}{" "}
                <span className="flex flex-row-reverse items-baseline justify-end gap-1.5">
                  {column.isYou ? <span className="text-xs text-muted-foreground">{HOME_COPY.pulseYou}</span> : null}{" "}
                  <span className="text-lg leading-none font-bold mono-figures">{column.count}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
