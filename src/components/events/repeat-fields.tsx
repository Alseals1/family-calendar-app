import { FieldError } from "@/components/auth/field-error";
import { TextField } from "@/components/auth/text-field";
import { Label } from "@/components/ui/label";
import { FIELD_CLASS } from "@/components/ui/field-classes";
import { REPEAT_COPY } from "@/lib/copy";
import type { EventFormErrors, EventFormValues } from "@/lib/events/form-values";
import { REPEAT_CHOICES, type RepeatChoice } from "@/lib/events/schema";
import { cn } from "@/lib/utils";

/** Months always have days 1 to 28; a later day is skipped in some months (D-27). */
const ALWAYS_IN_MONTH = 28;

type RepeatFieldsProps = {
  /** The event's start date (`yyyy-MM-dd`): it names the weekday and the day of the month. */
  startDate: string;
  repeatRule: RepeatChoice;
  repeatUntil: string;
  errors: Pick<EventFormErrors, "repeatUntil" | "timeZone">;
  onChange: (patch: Partial<Pick<EventFormValues, "repeatRule" | "repeatUntil">>) => void;
};

function choiceLabel(choice: RepeatChoice, weekday: number | null, day: number | null): string {
  if (choice === "weekly" && weekday !== null) return REPEAT_COPY.weeklyOn(weekday);
  if (choice === "monthly" && day !== null) return REPEAT_COPY.monthlyOn(day);
  return choice === "none" ? REPEAT_COPY.none : REPEAT_COPY.fieldLabel;
}

/**
 * T21 (#76, D-20, D-24): a native select for how the event repeats, and an optional, inclusive
 * "Ends on" date once it does. The choices follow the start date ("Weekly on Tuesday", "Monthly on
 * day 15"); a monthly repeat after the 28th says which months it skips.
 */
export function RepeatFields({ startDate, repeatRule, repeatUntil, errors, onChange }: RepeatFieldsProps) {
  const start = Date.parse(`${startDate}T00:00:00Z`);
  const readable = !Number.isNaN(start);
  const weekday = readable ? new Date(start).getUTCDay() : null;
  const day = readable ? new Date(start).getUTCDate() : null;
  const repeating = repeatRule !== "none";
  const skipsMonths = repeatRule === "monthly" && day !== null && day > ALWAYS_IN_MONTH;
  const describedBy = [skipsMonths ? "repeat-skip-hint" : null, errors.timeZone ? "repeat-error" : null]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="repeatRule">{REPEAT_COPY.fieldLabel}</Label>
        <select
          id="repeatRule"
          name="repeatRule"
          value={repeatRule}
          aria-describedby={describedBy || undefined}
          aria-invalid={errors.timeZone ? true : undefined}
          onChange={(event) => onChange({ repeatRule: event.target.value as RepeatChoice })}
          className={cn(FIELD_CLASS, "min-h-11")}
        >
          {REPEAT_CHOICES.map((choice) => (
            <option key={choice} value={choice}>
              {choiceLabel(choice, weekday, day)}
            </option>
          ))}
        </select>
        {skipsMonths && day !== null ? (
          <p id="repeat-skip-hint" className="text-sm text-muted-foreground">
            {REPEAT_COPY.skipHint(day)}
          </p>
        ) : null}
        <FieldError id="repeat-error" message={errors.timeZone} />
      </div>
      {repeating ? (
        <div className="flex flex-col gap-1.5">
          <TextField
            name="repeatUntil"
            label={REPEAT_COPY.untilLabel}
            type="date"
            value={repeatUntil}
            min={readable ? startDate : undefined}
            error={errors.repeatUntil}
            aria-describedby={errors.repeatUntil ? "repeatUntil-error repeatUntil-hint" : "repeatUntil-hint"}
            onChange={(event) => onChange({ repeatUntil: event.target.value })}
          />
          <p id="repeatUntil-hint" className="text-sm text-muted-foreground">
            {REPEAT_COPY.untilHint}
          </p>
        </div>
      ) : null}
    </div>
  );
}
