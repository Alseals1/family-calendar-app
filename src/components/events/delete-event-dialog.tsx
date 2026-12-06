"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { EVENT_COPY, REPEAT_COPY } from "@/lib/copy";
import { deleteEventAction, deleteOccurrenceAction } from "@/lib/events/actions";
import type { EventActionResult } from "@/lib/events/form-state";
import type { CalendarEvent, OccurrenceScope } from "@/lib/events/schema";
import { ScopeDialog } from "./scope-choice";

type DeleteEventDialogProps = {
  open: boolean;
  eventId: string;
  /** The event as shown. An occurrence of a series asks which events to delete (T21). */
  event?: CalendarEvent;
  onClose: () => void;
  onDeleted: () => void;
};

/** The in-app "are you sure" for deleting an event. Never the browser's confirm box. */
export function DeleteEventDialog({ open, eventId, event, onClose, onDeleted }: DeleteEventDialogProps) {
  const [pending, startTransition] = useTransition();

  function run(action: () => Promise<EventActionResult>, success: string) {
    startTransition(async () => {
      const outcome = await action();
      if (outcome.status === "ok") {
        toast.success(success);
        onDeleted();
        return;
      }
      toast.error(outcome.formError ?? EVENT_COPY.deleteFailed);
    });
  }

  if (event?.seriesId && event.occurrenceDate) {
    const occurrenceDate = event.occurrenceDate;
    // A cancelled occurrence cannot be cancelled again (spec criterion 15).
    const options: OccurrenceScope[] = event.isCancelled ? ["following", "all"] : ["this", "following", "all"];
    return (
      <ScopeDialog
        open={open}
        title={REPEAT_COPY.deleteScopeTitle}
        options={options}
        confirmLabel={EVENT_COPY.delete}
        destructive
        pending={pending}
        pendingLabel={EVENT_COPY.deleting}
        onConfirm={(scope) =>
          run(
            () => deleteOccurrenceAction({ eventId: event.id, occurrenceDate, scope }),
            scope === "this" ? REPEAT_COPY.cancelledToast : EVENT_COPY.deleted,
          )
        }
        onClose={onClose}
      />
    );
  }

  return (
    <ResponsiveDialog
      open={open}
      onClose={onClose}
      title={EVENT_COPY.deleteConfirmTitle}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={pending}>
            {EVENT_COPY.cancel}
          </Button>
          <Button variant="destructive" onClick={() => run(() => deleteEventAction(eventId), EVENT_COPY.deleted)} disabled={pending}>
            {pending ? EVENT_COPY.deleting : EVENT_COPY.deleteConfirm}
          </Button>
        </>
      }
    >
      <p>{EVENT_COPY.deleteConfirmBody}</p>
    </ResponsiveDialog>
  );
}
