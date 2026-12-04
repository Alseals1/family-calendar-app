"use client";

import { useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { FieldError } from "@/components/auth/field-error";
import { TextField } from "@/components/auth/text-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { EVENT_COPY } from "@/lib/copy";
import { createEventAction, updateEventAction } from "@/lib/events/actions";
import { toEventInput, type EventFormErrors, type EventFormValues } from "@/lib/events/form-values";
import type { AssignableMember } from "@/lib/events/members";
import { DateTimeFields } from "./date-time-fields";
import { MemberChips } from "./member-chips";
import { VisibilitySelect } from "./visibility-select";

type EventFormProps = {
  members: AssignableMember[];
  initialValues: EventFormValues;
  /** Set when editing; a new event has none. */
  eventId?: string;
  canChangeVisibility: boolean;
  /** The viewer's IANA zone, for turning local date and time into UTC. */
  timeZone: string;
  onSaved: (id: string) => void;
  onCancel: () => void;
};

/** Create or edit an event. Checks with the shared schema first; the server action checks again. */
export function EventForm({
  members,
  initialValues,
  eventId,
  canChangeVisibility,
  timeZone,
  onSaved,
  onCancel,
}: EventFormProps) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState<EventFormErrors>({});
  const [formError, setFormError] = useState<string>();
  const [pending, startTransition] = useTransition();

  const patch = (change: Partial<EventFormValues>) => setValues((current) => ({ ...current, ...change }));

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(undefined);
    const result = toEventInput(values, timeZone);
    if (!result.ok) {
      setErrors(result.fieldErrors);
      return;
    }
    setErrors({});
    startTransition(async () => {
      const outcome = eventId
        ? await updateEventAction(eventId, result.input)
        : await createEventAction(result.input);
      if (outcome.status === "ok") {
        toast.success(eventId ? EVENT_COPY.updated : EVENT_COPY.created);
        onSaved(outcome.id);
        return;
      }
      setErrors(outcome.fieldErrors ?? {});
      setFormError(outcome.formError);
      toast.error(outcome.formError ?? EVENT_COPY.saveFailed);
    });
  }

  return (
    <form noValidate onSubmit={onSubmit} className="flex flex-col gap-4">
      <TextField
        name="title"
        label={EVENT_COPY.titleLabel}
        value={values.title}
        error={errors.title}
        onChange={(event) => patch({ title: event.target.value })}
        autoComplete="off"
      />
      <DateTimeFields values={values} errors={errors} onChange={patch} />
      <TextField
        name="location"
        label={EVENT_COPY.locationLabel}
        value={values.location}
        error={errors.location}
        onChange={(event) => patch({ location: event.target.value })}
        autoComplete="off"
      />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="description">{EVENT_COPY.descriptionLabel}</Label>
        <Textarea
          id="description"
          name="description"
          value={values.description}
          aria-invalid={errors.description ? true : undefined}
          aria-describedby={errors.description ? "description-error" : undefined}
          onChange={(event) => patch({ description: event.target.value })}
        />
        <FieldError id="description-error" message={errors.description} />
      </div>
      <MemberChips members={members} value={values.assignedMemberIds} onChange={(ids) => patch({ assignedMemberIds: ids })} />
      <VisibilitySelect
        value={values.visibility}
        onChange={(visibility) => patch({ visibility })}
        disabled={!canChangeVisibility}
        hint={canChangeVisibility ? undefined : EVENT_COPY.visibilityLocked}
        error={errors.visibility}
      />
      {formError ? (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      ) : null}
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="outline" onClick={onCancel}>
          {EVENT_COPY.cancel}
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? EVENT_COPY.saving : EVENT_COPY.save}
        </Button>
      </div>
    </form>
  );
}
