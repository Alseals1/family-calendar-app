import { Check } from "lucide-react";
import type { PulseColumn } from "@/lib/calendar/pulse";
import { HOME_COPY } from "@/lib/copy";
import { cn } from "@/lib/utils";

type PulseBarProps = {
  columns: PulseColumn[];
  selectedId: string | null;
  /** The tapped column, or null when it was the selected one. */
  onSelect: (id: string | null) => void;
  /** The viewer's own column says "You". Leave it out where no one is signed in. */
  viewerMemberId?: string;
  /** Name and count on one line on a wide landscape screen, where height is scarce (the wall display). */
  compact?: boolean;
};

/**
 * The Family Pulse bar (DESIGN.md, Family Pulse column): today's count per person. Tapping a column
 * highlights that person. Selection shows as a check, a thicker cap and a rule, never color alone.
 */
export function PulseBar({ columns, selectedId, onSelect, viewerMemberId, compact = false }: PulseBarProps) {
  return (
    <div
      role="group"
      aria-label={HOME_COPY.pulseLabel}
      className="flex shrink-0 divide-x divide-border overflow-x-auto rounded-control border border-border bg-surface"
    >
      {columns.map((column) => {
        const selected = column.id === selectedId;
        return (
          <button
            key={column.id}
            type="button"
            aria-pressed={selected}
            aria-label={HOME_COPY.pulseColumn(column.name, column.count)}
            onClick={() => onSelect(selected ? null : column.id)}
            className={cn(
              "flex min-w-14 flex-1 flex-col border-b-2 transition-colors duration-(--duration-fast) hover:bg-accent focus-ring-inset",
              "min-h-16",
              compact && "lg:landscape:min-h-11",
              selected ? "border-b-primary bg-accent" : "border-b-transparent",
            )}
          >
            {/* A fixed box, so the thicker cap moves nothing. */}
            <span aria-hidden="true" className="flex h-1.5 w-full items-start">
              <span data-cap className={cn("w-full", selected ? "h-1.5" : "h-1")} style={{ backgroundColor: column.color }} />
            </span>
            <span
              className={cn(
                "flex w-full flex-1 flex-col items-center justify-center px-1 pb-1",
                compact && "lg:landscape:flex-row lg:landscape:gap-2",
              )}
            >
              <span className={cn("flex max-w-full items-center gap-1 text-xs font-bold", compact && "lg:landscape:text-sm")}>
                {selected ? (
                  <Check aria-hidden="true" className="size-3 shrink-0" />
                ) : (
                  <span
                    aria-hidden="true"
                    className="size-2 shrink-0 rounded-full"
                    style={{ backgroundColor: column.color }}
                  />
                )}
                <span className="truncate">{column.name}</span>
              </span>{" "}
              {column.id === viewerMemberId ? (
                <span className="text-xs text-muted-foreground">{HOME_COPY.pulseYou}</span>
              ) : null}{" "}
              <span className="text-base font-semibold mono-figures">{column.count}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
