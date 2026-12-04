import { Button } from "@/components/ui/button";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { dayLabel } from "@/lib/calendar/labels";
import { eventsOnDay } from "@/lib/calendar/month-layout";
import { EVENT_COPY } from "@/lib/copy";
import type { DateKey } from "@/lib/dates/all-day";
import { eventColor } from "@/lib/events/color";
import { formatEventTime } from "@/lib/events/format";
import type { FilterMember } from "@/lib/events/scope-filter";
import type { CalendarEvent } from "@/lib/events/schema";

type DayEventsDialogProps = {
  /** The day to list; `null` keeps the dialog closed. */
  date: DateKey | null;
  events: CalendarEvent[];
  members: FilterMember[];
  timeZone: string;
  onOpenEvent: (eventId: string) => void;
  onClose: () => void;
};

/** Every event on one day, opened from "+N more". */
export function DayEventsDialog({ date, events, members, timeZone, onOpenEvent, onClose }: DayEventsDialogProps) {
  return (
    <ResponsiveDialog
      open={date !== null}
      onClose={onClose}
      title={date ? dayLabel(date) : ""}
      footer={
        <Button variant="outline" onClick={onClose}>
          {EVENT_COPY.close}
        </Button>
      }
    >
      <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
        {date
          ? eventsOnDay(events, date, timeZone).map((event) => (
              <li key={event.id}>
                <button
                  type="button"
                  onClick={() => onOpenEvent(event.id)}
                  className="flex min-h-11 w-full items-center gap-3 px-4 py-2 text-left outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span
                    aria-hidden="true"
                    className="size-4 shrink-0 rounded-full"
                    style={{ backgroundColor: eventColor(event, members) }}
                  />
                  <span className="min-w-0 flex-1 break-words font-medium">{event.title}</span>
                  <span className="shrink-0 text-sm text-muted-foreground">{formatEventTime(event, timeZone)}</span>
                </button>
              </li>
            ))
          : null}
      </ul>
    </ResponsiveDialog>
  );
}
