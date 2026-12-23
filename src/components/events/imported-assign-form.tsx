"use client";

import { useState, useTransition } from "react";
import { TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { EVENT_COPY, FEED_COPY } from "@/lib/copy";
import { setImportedEventAssignmentsAction } from "@/lib/events/actions";
import type { AssignableMember } from "@/lib/events/members";
import { MemberChips } from "./member-chips";

type ImportedAssignFormProps = {
  eventId: string;
  members: AssignableMember[];
  /** Who the event is for now. */
  value: string[];
};

/**
 * Who an imported event is for (D-26, D-34). Any adult of the family may set it; it applies to every
 * date of the event, also dates a later refresh adds. Everything else about the event is read-only.
 */
export function ImportedAssignForm({ eventId, members, value }: ImportedAssignFormProps) {
  const [chosen, setChosen] = useState(value);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function save() {
    setError(undefined);
    startTransition(async () => {
      const result = await setImportedEventAssignmentsAction(eventId, chosen);
      if (result.status === "ok") {
        toast.success(FEED_COPY.assignedToast);
        return;
      }
      setError(result.formError ?? result.fieldErrors?.assignedMemberIds ?? EVENT_COPY.assignmentsFailed);
    });
  }

  return (
    <div className="flex flex-col gap-2">
      <MemberChips members={members} value={chosen} onChange={setChosen} />
      <p className="text-sm text-muted-foreground">{FEED_COPY.assignHint}</p>
      {error ? (
        <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>{error}</span>
        </p>
      ) : null}
      <Button className="self-end" onClick={save} disabled={pending}>
        {pending ? FEED_COPY.assignPending : FEED_COPY.assignSave}
      </Button>
    </div>
  );
}
