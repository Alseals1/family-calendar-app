"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { FieldError } from "@/components/auth/field-error";
import { Button } from "@/components/ui/button";
import { CHOICE_INPUT_CLASS, CHOICE_ROW_CLASS } from "@/components/ui/choice";
import { FIELD_CLASS } from "@/components/ui/field-classes";
import { Label } from "@/components/ui/label";
import { fieldErrors } from "@/lib/auth/schemas";
import { REMINDER_COPY } from "@/lib/copy";
import { saveReminderSettings } from "@/lib/reminders/actions";
import { browserTimeZone } from "@/lib/reminders/browser-device";
import {
  LEAD_MINUTES,
  MORNING_HOURS,
  REMINDER_MODES,
  reminderSettingsSchema,
  type ReminderSettings,
} from "@/lib/reminders/schemas";
import { cn } from "@/lib/utils";

type Errors = Partial<Record<keyof ReminderSettings, string>>;

const LEAD_OPTIONS = LEAD_MINUTES.map((value) => ({ value, label: REMINDER_COPY.leadTimes[value] }));
const HOUR_OPTIONS = MORNING_HOURS.map((value) => ({ value, label: REMINDER_COPY.morningHour(value) }));

/**
 * Off, Before each event or a Morning digest, with only the fields the choice uses. A hidden field
 * keeps its value, so going back to a choice finds it as it was. Saved with this browser's time zone.
 */
export function ReminderSettingsForm({ settings }: { settings: ReminderSettings }) {
  const id = useId();
  const [values, setValues] = useState(settings);
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = reminderSettingsSchema.safeParse({ ...values, timeZone: browserTimeZone() });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed));
      return;
    }
    setErrors({});
    setFormError(undefined);
    startTransition(async () => {
      const result = await saveReminderSettings(parsed.data);
      if (!result.ok) {
        setErrors(result.fieldErrors ?? {});
        setFormError(result.formError ?? result.fieldErrors?.timeZone);
        return;
      }
      toast.success(REMINDER_COPY.savedToast);
    });
  }

  const set = (change: Partial<ReminderSettings>) => setValues((now) => ({ ...now, ...change }));
  const modeErrorId = `${id}-mode-error`;
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <fieldset aria-describedby={errors.mode ? modeErrorId : undefined} className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-medium">{REMINDER_COPY.modeLabel}</legend>
        {REMINDER_MODES.map((mode) => (
          <label key={mode} className={CHOICE_ROW_CLASS}>
            <input
              type="radio"
              name={`${id}-mode`}
              value={mode}
              checked={values.mode === mode}
              onChange={() => set({ mode })}
              aria-labelledby={`${id}-${mode}`}
              aria-describedby={`${id}-${mode}-hint`}
              className={CHOICE_INPUT_CLASS}
            />
            <span className="flex min-w-0 flex-col gap-0.5">
              <span id={`${id}-${mode}`} className="text-sm font-semibold">
                {REMINDER_COPY.modes[mode].label}
              </span>
              <span id={`${id}-${mode}-hint`} className="text-sm text-muted-foreground">
                {REMINDER_COPY.modes[mode].hint}
              </span>
            </span>
          </label>
        ))}
        <FieldError id={modeErrorId} message={errors.mode} />
      </fieldset>
      {values.mode === "each" ? (
        <SelectField
          id={`${id}-lead`}
          label={REMINDER_COPY.leadLabel}
          options={LEAD_OPTIONS}
          value={values.leadMinutes}
          onChange={(leadMinutes) => set({ leadMinutes })}
          error={errors.leadMinutes}
        />
      ) : null}
      {values.mode !== "off" ? (
        <SelectField
          id={`${id}-hour`}
          label={values.mode === "each" ? REMINDER_COPY.allDayHourLabel : REMINDER_COPY.digestHourLabel}
          options={HOUR_OPTIONS}
          value={values.morningHour}
          onChange={(morningHour) => set({ morningHour })}
          error={errors.morningHour}
        />
      ) : null}
      {formError ? (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      ) : null}
      <Button type="submit" className="self-start" disabled={pending}>
        {pending ? REMINDER_COPY.pending : REMINDER_COPY.submit}
      </Button>
    </form>
  );
}

type SelectFieldProps<T extends number> = {
  id: string;
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  error?: string;
};

function SelectField<T extends number>({ id, label, options, value, onChange, error }: SelectFieldProps<T>) {
  const errorId = `${id}-error`;
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        value={value}
        onChange={(event) => {
          const chosen = options.find((option) => String(option.value) === event.target.value);
          if (chosen) onChange(chosen.value);
        }}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        className={cn(FIELD_CLASS, "min-h-11")}
      >
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
      <FieldError id={errorId} message={error} />
    </div>
  );
}
