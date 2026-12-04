"use client";

import { useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { fieldErrors } from "@/lib/auth/schemas";
import { FAMILY_COPY } from "@/lib/copy";
import { updateMyColor } from "@/lib/family/actions";
import { ownColorSchema } from "@/lib/family/schemas";
import { ColorPicker } from "./color-picker";

type OwnColorFormProps = { currentColor: string; onDone?: () => void; onCancel?: () => void };

/** The palette and Save, for an adult changing their own calendar color. */
export function OwnColorForm({ currentColor, onDone, onCancel }: OwnColorFormProps) {
  const [colorError, setColorError] = useState<string>();
  const [formError, setFormError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = ownColorSchema.safeParse({ color: new FormData(event.currentTarget).get("color") });
    if (!parsed.success) {
      setColorError(fieldErrors(parsed).color);
      return;
    }
    setColorError(undefined);
    setFormError(undefined);
    startTransition(async () => {
      const { ok } = await updateMyColor(parsed.data);
      if (!ok) {
        setFormError(FAMILY_COPY.colorSaveFailed);
        return;
      }
      toast.success(FAMILY_COPY.colorSavedToast);
      onDone?.();
    });
  }

  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-3">
      <ColorPicker defaultValue={currentColor} error={colorError} />
      {formError ? (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      ) : null}
      <div className="flex gap-2">
        {onCancel ? (
          <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
            {FAMILY_COPY.cancel}
          </Button>
        ) : null}
        <Button type="submit" disabled={pending}>
          {FAMILY_COPY.saveColor}
        </Button>
      </div>
    </form>
  );
}
