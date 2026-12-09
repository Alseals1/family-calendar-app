import { Plus } from "lucide-react";
import { EVENT_COPY } from "@/lib/copy";

/**
 * The phone + Event (DESIGN.md, Layout): a pill 16 px from the right and 72 px from the bottom, which
 * is 14 px above the 57 px tab bar (it never covers it). It is the only element with `shadow-float`.
 * From `md` the sidebar's button replaces it, so exactly one "New event" button is ever on offer.
 */
export function NewEventPill({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="fixed right-4 bottom-18 z-30 inline-flex min-h-12 items-center gap-2 rounded-full bg-primary px-5 text-sm font-semibold text-primary-foreground shadow-float transition-colors duration-(--duration-fast) hover:bg-primary-hover focus-ring md:hidden"
    >
      <Plus aria-hidden="true" className="size-5" />
      {EVENT_COPY.newEventButton}
    </button>
  );
}
