import { Button } from "@/components/ui/button";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { dayLabel } from "@/lib/calendar/labels";
import { eventsOnDay } from "@/lib/calendar/month-layout";
import { EVENT_COPY } from "@/lib/copy";
import type { DateKey } from "@/lib/dates/all-day";
import { formatEventTime } from "@/lib/events/format";
import type { FilterMember } from "@/lib/events/scope-filter";
import type { CalendarEvent } from "@/lib/events/schema";
import { EventRow } from "./event-row";
import { RULED_LIST_CLASS } from "@/components/layout/section";

type DayEventsDialogProps = {
  /** The day to list; `null` keeps the dialog closed. */
  date: DateKey | null;
  events: CalendarEvent[];
  members: FilterMember[];
  timeZone: string;
  onOpenEvent: (eventKey: string) => void;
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
      <ul className={RULED_LIST_CLASS}>
        {date
          ? eventsOnDay(events, date, timeZone).map((event) => (
              <li key={event.key}>
                <EventRow event={event} members={members} time={formatEventTime(event, timeZone)} onOpen={onOpenEvent} />
              </li>
            ))
          : null}
      </ul>
    </ResponsiveDialog>
  );
}
