import { Button } from "@/components/ui/button";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { EVENT_COPY } from "@/lib/copy";
import type { CalendarScope } from "@/lib/events/defaults";
import { eventFormValuesFrom, newEventFormValues } from "@/lib/events/form-values";
import type { AssignableMember } from "@/lib/events/members";
import { canChangeVisibility, canEditEvent } from "@/lib/events/permissions";
import type { CalendarEvent } from "@/lib/events/schema";
import { DeleteEventDialog } from "./delete-event-dialog";
import { EventDetails } from "./event-details";
import { EventForm } from "./event-form";
import type { useEventDialogs } from "./use-event-dialogs";

type EventDialogsProps = {
  dialogs: ReturnType<typeof useEventDialogs>;
  /** The events the viewer may see. */
  events: CalendarEvent[];
  members: AssignableMember[];
  userId: string;
  /** The calendar the person is looking at: Family Calendar starts a new event at Family visibility. */
  scope: CalendarScope;
  timeZone: string;
  /** When the open dialog was opened: the defaults for a new event are "now", so take it at open. */
  openedAt: Date;
  onOpenEdit: (eventKey: string) => void;
};

/** The create, edit, details and delete dialogs of an event, driven by `useEventDialogs`. */
export function EventDialogs({ dialogs, events, members, userId, scope, timeZone, openedAt, onOpenEdit }: EventDialogsProps) {
  const state = dialogs.state;
  const selected =
    state.kind === "details" || state.kind === "edit" || state.kind === "delete"
      ? events.find((e) => e.key === state.eventKey)
      : undefined;

  return (
    <>
      <ResponsiveDialog open={state.kind === "create"} onClose={dialogs.close} title={EVENT_COPY.createTitle}>
        <EventForm
          members={members}
          initialValues={newEventFormValues({
            now: openedAt,
            timeZone,
            scope,
            date: state.kind === "create" ? state.date : undefined,
          })}
          canChangeVisibility
          timeZone={timeZone}
          onSaved={dialogs.close}
          onCancel={dialogs.close}
        />
      </ResponsiveDialog>
      <ResponsiveDialog open={state.kind === "edit" && !!selected} onClose={dialogs.backToDetails} title={EVENT_COPY.editTitle}>
        {selected ? (
          <EventForm
            members={members}
            initialValues={eventFormValuesFrom(selected, timeZone, openedAt)}
            eventId={selected.id}
            occurrence={
              selected.seriesId && selected.occurrenceDate
                ? { eventId: selected.id, occurrenceDate: selected.occurrenceDate }
                : undefined
            }
            canChangeVisibility={canChangeVisibility(selected, userId)}
            timeZone={timeZone}
            onSaved={dialogs.backToDetails}
            onCancel={dialogs.backToDetails}
          />
        ) : null}
      </ResponsiveDialog>
      <ResponsiveDialog
        open={(state.kind === "details" || state.kind === "delete") && !!selected}
        onClose={dialogs.close}
        title={EVENT_COPY.detailsTitle}
        footer={<Button variant="outline" onClick={dialogs.close}>{EVENT_COPY.close}</Button>}
      >
        {selected ? (
          <EventDetails
            event={selected}
            members={members}
            timeZone={timeZone}
            canEdit={canEditEvent(selected, userId)}
            onEdit={() => onOpenEdit(selected.key)}
            onDelete={() => dialogs.openDelete(selected.key)}
          />
        ) : null}
      </ResponsiveDialog>
      {state.kind === "delete" && selected ? (
        <DeleteEventDialog
          open
          eventId={selected.id}
          event={selected}
          onClose={dialogs.backToDetails}
          onDeleted={dialogs.close}
        />
      ) : null}
    </>
  );
}
