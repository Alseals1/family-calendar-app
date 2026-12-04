"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { FieldError } from "@/components/auth/field-error";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { fieldErrors } from "@/lib/auth/schemas";
import { CALENDAR_VIEWS } from "@/lib/calendar/view";
import { CALENDAR_COPY, SETTINGS_COPY } from "@/lib/copy";
import type { CalendarView, WeekStartsOn } from "@/lib/dates/ranges";
import { updatePreferences } from "@/lib/settings/actions";
import { preferencesSchema } from "@/lib/settings/schemas";

type PreferencesFormProps = { weekStartsOn: WeekStartsOn; defaultView: CalendarView };
type Errors = Partial<Record<"weekStartsOn" | "defaultView", string>>;

const WEEK_STARTS: { value: WeekStartsOn; label: string }[] = [
  { value: 0, label: SETTINGS_COPY.sunday },
  { value: 1, label: SETTINGS_COPY.monday },
];

/**
 * Week start (two native radios in a fieldset) and default view (a labelled native select), saved
 * to the user's own profile. Validated with the shared schema here and again in the action.
 */
export function PreferencesForm({ weekStartsOn, defaultView }: PreferencesFormProps) {
  const id = useId();
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const parsed = preferencesSchema.safeParse({
      weekStartsOn: data.get("weekStartsOn"),
      defaultView: data.get("defaultView"),
    });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed));
      return;
    }
    setErrors({});
    setFormError(undefined);
    startTransition(async () => {
      const result = await updatePreferences(parsed.data);
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        setFormError(result.formError);
        return;
      }
      toast.success(SETTINGS_COPY.preferencesSavedToast);
    });
  }

  const viewId = `${id}-view`;
  const weekErrorId = `${id}-week-error`;
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <fieldset aria-describedby={errors.weekStartsOn ? weekErrorId : undefined} className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{SETTINGS_COPY.weekStartsOnLabel}</legend>
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {WEEK_STARTS.map(({ value, label }) => (
            <label key={value} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
              <input
                type="radio"
                name="weekStartsOn"
                value={value}
                defaultChecked={value === weekStartsOn}
                className="size-5 accent-primary"
              />
              {label}
            </label>
          ))}
        </div>
        <FieldError id={weekErrorId} message={errors.weekStartsOn} />
      </fieldset>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={viewId}>{SETTINGS_COPY.defaultViewLabel}</Label>
        <select
          id={viewId}
          name="defaultView"
          defaultValue={defaultView}
          aria-invalid={errors.defaultView ? true : undefined}
          aria-describedby={errors.defaultView ? `${viewId}-error` : undefined}
          className="min-h-11 w-full rounded-lg border border-input bg-background px-3 text-base outline-none transition-colors focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive md:text-sm"
        >
          {CALENDAR_VIEWS.map((view) => (
            <option key={view} value={view}>
              {CALENDAR_COPY.views[view]}
            </option>
          ))}
        </select>
        <FieldError id={`${viewId}-error`} message={errors.defaultView} />
      </div>
      {formError ? (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      ) : null}
      <Button type="submit" className="self-start" disabled={pending}>
        {pending ? SETTINGS_COPY.preferencesPending : SETTINGS_COPY.preferencesSubmit}
      </Button>
    </form>
  );
}
