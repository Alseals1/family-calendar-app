import { FieldError } from "@/components/auth/field-error";
import { EVENT_COPY, VISIBILITY_LABELS } from "@/lib/copy";
import { VISIBILITIES, type Visibility } from "@/lib/events/schema";
import { cn } from "@/lib/utils";
import { CHOICE_INPUT_CLASS, CHOICE_ROW_CLASS } from "@/components/ui/choice";
import { VISIBILITY_ICONS } from "./visibility-icons";

type VisibilitySelectProps = {
  value: Visibility;
  onChange: (value: Visibility) => void;
  disabled: boolean;
  hint?: string;
  error?: string;
};

/** Who can see an event (D-03): three native radios, so the keyboard and screen readers just work. Each label has its icon (D-28). */
export function VisibilitySelect({ value, onChange, disabled, hint, error }: VisibilitySelectProps) {
  const describedBy = [hint ? "visibility-hint" : null, error ? "visibility-error" : null]
    .filter(Boolean)
    .join(" ");
  return (
    <fieldset disabled={disabled} aria-describedby={describedBy || undefined} className="flex flex-col gap-2">
      <legend className="mb-1.5 text-sm font-medium">{EVENT_COPY.visibilityLabel}</legend>
      {VISIBILITIES.map((option) => {
        const Icon = VISIBILITY_ICONS[option];
        return (
          <label key={option} className={cn(CHOICE_ROW_CLASS, "items-center text-sm has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60")}>
            <input
              type="radio"
              name="visibility"
              value={option}
              checked={value === option}
              onChange={() => onChange(option)}
              className={CHOICE_INPUT_CLASS}
            />
            <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            {VISIBILITY_LABELS[option]}
          </label>
        );
      })}
      {hint ? (
        <p id="visibility-hint" className="text-sm text-muted-foreground">
          {hint}
        </p>
      ) : null}
      <FieldError id="visibility-error" message={error} />
    </fieldset>
  );
}
