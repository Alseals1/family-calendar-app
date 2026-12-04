"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { EVENT_COPY } from "@/lib/copy";
import { deleteEventAction } from "@/lib/events/actions";

type DeleteEventDialogProps = {
  open: boolean;
  eventId: string;
  onClose: () => void;
  onDeleted: () => void;
};

/** The in-app "are you sure" for deleting an event. Never the browser's confirm box. */
export function DeleteEventDialog({ open, eventId, onClose, onDeleted }: DeleteEventDialogProps) {
  const [pending, startTransition] = useTransition();

  function confirm() {
    startTransition(async () => {
      const outcome = await deleteEventAction(eventId);
      if (outcome.status === "ok") {
        toast.success(EVENT_COPY.deleted);
        onDeleted();
        return;
      }
      toast.error(outcome.formError ?? EVENT_COPY.deleteFailed);
    });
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
          <Button variant="destructive" onClick={confirm} disabled={pending}>
            {pending ? EVENT_COPY.deleting : EVENT_COPY.deleteConfirm}
          </Button>
        </>
      }
    >
      <p>{EVENT_COPY.deleteConfirmBody}</p>
    </ResponsiveDialog>
  );
}
