"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { CHOICE_INPUT_CLASS, CHOICE_ROW_CLASS } from "@/components/ui/choice";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { EVENT_COPY, REPEAT_COPY } from "@/lib/copy";
import type { OccurrenceScope } from "@/lib/events/schema";
import { cn } from "@/lib/utils";

type ScopeDialogProps = {
  open: boolean;
  /** "Edit recurring event" or "Delete recurring event"; it also names the radio group. */
  title: string;
  /** The scopes on offer, in order. "This event" is left out when it cannot apply. */
  options: OccurrenceScope[];
  confirmLabel: string;
  /** Delete confirms with the destructive button; Save with the primary one. */
  destructive?: boolean;
  pending: boolean;
  pendingLabel?: string;
  onConfirm: (scope: OccurrenceScope) => void;
  onClose: () => void;
};

/**
 * T21 (#76): which occurrences a save or delete reaches. Native radios in choice rows (the selected
 * row has the 2 px ink rule and the sunken fill, so it never relies on color), inside the shared
 * ResponsiveDialog: a bottom sheet on phones, a centred dialog from `sm` up. Never the browser's confirm.
 */
export function ScopeDialog({
  open,
  title,
  options,
  confirmLabel,
  destructive = false,
  pending,
  pendingLabel,
  onConfirm,
  onClose,
}: ScopeDialogProps) {
  return (
    <ResponsiveDialog open={open} onClose={onClose} title={title}>
      {open ? (
        <ScopeForm
          title={title}
          options={options}
          confirmLabel={confirmLabel}
          destructive={destructive}
          pending={pending}
          pendingLabel={pendingLabel}
          onConfirm={onConfirm}
          onClose={onClose}
        />
      ) : null}
    </ResponsiveDialog>
  );
}

function ScopeForm({
  title,
  options,
  confirmLabel,
  destructive,
  pending,
  pendingLabel,
  onConfirm,
  onClose,
}: Omit<ScopeDialogProps, "open">) {
  const [scope, setScope] = useState<OccurrenceScope>(options[0]);
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        onConfirm(scope);
      }}
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">{title}</legend>
        {options.map((option) => (
          <label key={option} className={cn(CHOICE_ROW_CLASS, "items-center text-sm")}>
            <input
              type="radio"
              name="scope"
              value={option}
              checked={scope === option}
              onChange={() => setScope(option)}
              className={CHOICE_INPUT_CLASS}
            />
            {REPEAT_COPY.scopes[option]}
          </label>
        ))}
      </fieldset>
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose} disabled={pending}>
          {EVENT_COPY.cancel}
        </Button>
        <Button type="submit" variant={destructive ? "destructive" : "default"} disabled={pending}>
          {pending && pendingLabel ? pendingLabel : confirmLabel}
        </Button>
      </div>
    </form>
  );
}
