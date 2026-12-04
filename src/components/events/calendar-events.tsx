"use client";

import { CalendarDays, Plus } from "lucide-react";
import { useState } from "react";
import { EmptyState } from "@/components/layout/empty-state";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { NAV_COPY, EVENT_COPY } from "@/lib/copy";
import { eventColor } from "@/lib/events/color";
import { eventFormValuesFrom, newEventFormValues } from "@/lib/events/form-values";
import { formatEventTime } from "@/lib/events/format";
import type { AssignableMember } from "@/lib/events/members";
import { canChangeVisibility, canEditEvent } from "@/lib/events/permissions";
import type { CalendarEvent } from "@/lib/events/schema";
import { applyScope } from "@/lib/events/scope-filter";
import { DeleteEventDialog } from "./delete-event-dialog";
import { EventDetails } from "./event-details";
import { EventForm } from "./event-form";
import { useBrowserTimeZone } from "./use-browser-time-zone";
import { useEventDialogs } from "./use-event-dialogs";

type CalendarEventsProps = { events: CalendarEvent[]; members: AssignableMember[]; userId: string };

/**
 * Temporary host until T13 replaces the list with the month grid: a "New event" button, an
 * upcoming-events list, and the create, edit, details and delete dialogs T13 will reuse.
 */
export function CalendarEvents({ events, members, userId }: CalendarEventsProps) {
  const timeZone = useBrowserTimeZone();
  const dialogs = useEventDialogs();
  // When a dialog opened: the defaults for a new event are "now", so take it at open, not at render.
  const [openedAt, setOpenedAt] = useState(() => new Date());
  // Second line of defence: another adult's private event is never drawn, whatever the server sent.
  const visible = applyScope(events, "all", userId);
  const state = dialogs.state;
  const selected = state.kind === "closed" || state.kind === "create" ? undefined : visible.find((e) => e.id === state.eventId);

  const openCreate = () => {
    setOpenedAt(new Date());
    dialogs.openCreate();
  };
  const openEdit = (id: string) => {
    setOpenedAt(new Date());
    dialogs.openEdit(id);
  };

  return (
    <>
      <PageHeader
        title={NAV_COPY.calendar}
        actions={
          <Button onClick={openCreate}>
            <Plus aria-hidden="true" className="size-4" />
            {EVENT_COPY.newEventButton}
          </Button>
        }
      />
      {visible.length === 0 ? (
        <EmptyState icon={CalendarDays} title={EVENT_COPY.noEventsTitle} body={EVENT_COPY.noEventsBody} />
      ) : (
        <section aria-labelledby="upcoming-heading" className="flex flex-col gap-2">
          <h2 id="upcoming-heading" className="text-sm font-medium text-muted-foreground">
            {EVENT_COPY.upcomingHeading}
          </h2>
          <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
            {visible.map((event) => (
              <li key={event.id}>
                <button
                  type="button"
                  onClick={() => dialogs.openDetails(event.id)}
                  className="flex min-h-11 w-full items-center gap-3 px-4 py-2 text-left outline-none hover:bg-accent focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  <span
                    aria-hidden="true"
                    className="size-4 shrink-0 rounded-full"
                    style={{ backgroundColor: eventColor(event, members) }}
                  />
                  <span className="min-w-0 flex-1 break-words font-medium">{event.title}</span>
                  {timeZone ? (
                    <span className="shrink-0 text-sm text-muted-foreground">{formatEventTime(event, timeZone)}</span>
                  ) : null}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {timeZone ? (
        <>
          <ResponsiveDialog open={state.kind === "create"} onClose={dialogs.close} title={EVENT_COPY.createTitle}>
            <EventForm
              members={members}
              initialValues={newEventFormValues({ now: openedAt, timeZone, scope: "my" })}
              canChangeVisibility
              timeZone={timeZone}
              onSaved={dialogs.close}
              onCancel={dialogs.close}
            />
          </ResponsiveDialog>
          <ResponsiveDialog
            open={state.kind === "edit" && !!selected}
            onClose={dialogs.backToDetails}
            title={EVENT_COPY.editTitle}
          >
            {selected ? (
              <EventForm
                members={members}
                initialValues={eventFormValuesFrom(selected, timeZone, openedAt)}
                eventId={selected.id}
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
                onEdit={() => openEdit(selected.id)}
                onDelete={() => dialogs.openDelete(selected.id)}
              />
            ) : null}
          </ResponsiveDialog>
          {state.kind === "delete" ? (
            <DeleteEventDialog
              open
              eventId={state.eventId}
              onClose={dialogs.backToDetails}
              onDeleted={dialogs.close}
            />
          ) : null}
        </>
      ) : null}
    </>
  );
}
