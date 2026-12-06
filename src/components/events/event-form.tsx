"use client";

import { useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { FieldError } from "@/components/auth/field-error";
import { TextField } from "@/components/auth/text-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { EVENT_COPY, REPEAT_COPY } from "@/lib/copy";
import { createEventAction, editOccurrenceAction, updateEventAction } from "@/lib/events/actions";
import type { EventActionResult } from "@/lib/events/form-state";
import {
  repeatRuleDate,
  toEventInput,
  type EventFormErrors,
  type EventFormValues,
  type EventInputPayload,
} from "@/lib/events/form-values";
import type { AssignableMember } from "@/lib/events/members";
import type { OccurrenceScope } from "@/lib/events/schema";
import { DateTimeFields } from "./date-time-fields";
import { MemberChips } from "./member-chips";
import { RepeatFields } from "./repeat-fields";
import { ScopeDialog } from "./scope-choice";
import { VisibilitySelect } from "./visibility-select";

type EventFormProps = {
  members: AssignableMember[];
  initialValues: EventFormValues;
  /** Set when editing; a new event has none. */
  eventId?: string;
  /** Set when editing one occurrence of a series (T21): Save then asks which events to change. */
  occurrence?: { eventId: string; occurrenceDate: string };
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
  occurrence,
  canChangeVisibility,
  timeZone,
  onSaved,
  onCancel,
}: EventFormProps) {
  const [values, setValues] = useState(initialValues);
  const [errors, setErrors] = useState<EventFormErrors>({});
  const [formError, setFormError] = useState<string>();
  const [pending, startTransition] = useTransition();
  /** The checked input waiting for a scope, while the scope choice is open. */
  const [awaitingScope, setAwaitingScope] = useState<EventInputPayload | null>(null);

  const patch = (change: Partial<EventFormValues>) => setValues((current) => ({ ...current, ...change }));

  // Visibility and Repeat change only for a whole series (spec criterion 8).
  const seriesFieldsChanged =
    values.visibility !== initialValues.visibility ||
    values.repeatRule !== initialValues.repeatRule ||
    values.repeatUntil !== initialValues.repeatUntil;
  const scopes: OccurrenceScope[] = seriesFieldsChanged ? ["following", "all"] : ["this", "following", "all"];

  function save(run: () => Promise<EventActionResult>) {
    startTransition(async () => {
      const outcome = await run();
      setAwaitingScope(null);
      if (outcome.status === "ok") {
        toast.success(eventId || occurrence ? EVENT_COPY.updated : EVENT_COPY.created);
        onSaved(outcome.id);
        return;
      }
      setErrors(outcome.fieldErrors ?? {});
      setFormError(outcome.formError);
      toast.error(outcome.formError ?? EVENT_COPY.saveFailed);
    });
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(undefined);
    const result = toEventInput(values, timeZone);
    if (!result.ok) {
      setErrors(result.fieldErrors);
      return;
    }
    setErrors({});
    if (occurrence) {
      setAwaitingScope(result.input);
      return;
    }
    save(() => (eventId ? updateEventAction(eventId, result.input) : createEventAction(result.input)));
  }

  function onScope(scope: OccurrenceScope) {
    const input = awaitingScope;
    if (!occurrence || !input) return;
    save(() => editOccurrenceAction({ ...occurrence, scope }, input));
  }

  return (
    <>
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
        <RepeatFields
          startDate={repeatRuleDate(values, initialValues, occurrence?.occurrenceDate)}
          repeatRule={values.repeatRule}
          repeatUntil={values.repeatUntil}
          errors={errors}
          onChange={patch}
        />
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
      {/* Outside the form: the scope choice is its own form, and forms do not nest. */}
      <ScopeDialog
        open={awaitingScope !== null}
        title={REPEAT_COPY.editScopeTitle}
        options={scopes}
        confirmLabel={EVENT_COPY.save}
        pending={pending}
        pendingLabel={EVENT_COPY.saving}
        onConfirm={onScope}
        onClose={() => setAwaitingScope(null)}
      />
    </>
  );
}
