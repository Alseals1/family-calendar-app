"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { FieldError } from "@/components/auth/field-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fieldErrors } from "@/lib/auth/schemas";
import { FAMILY_COPY, SETTINGS_COPY } from "@/lib/copy";
import { renameFamily } from "@/lib/family/actions";
import { renameFamilySchema } from "@/lib/family/schemas";

/** The owner's family name field and Save. Others never see this form (and RLS refuses them anyway). */
export function RenameFamilyForm({ familyName }: { familyName: string }) {
  const id = useId();
  const [nameError, setNameError] = useState<string>();
  const [formError, setFormError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = renameFamilySchema.safeParse({ name: new FormData(event.currentTarget).get("name") });
    if (!parsed.success) {
      setNameError(fieldErrors(parsed).name);
      return;
    }
    setNameError(undefined);
    setFormError(undefined);
    startTransition(async () => {
      const result = await renameFamily(parsed.data);
      if (!result.ok) {
        setNameError(result.fieldErrors?.name);
        setFormError(result.formError);
        return;
      }
      toast.success(SETTINGS_COPY.familyRenamedToast);
    });
  }

  const nameId = `${id}-name`;
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={nameId}>{FAMILY_COPY.familyNameLabel}</Label>
        <Input
          id={nameId}
          name="name"
          autoComplete="off"
          defaultValue={familyName}
          aria-invalid={nameError ? true : undefined}
          aria-describedby={nameError ? `${nameId}-error` : undefined}
        />
        <FieldError id={`${nameId}-error`} message={nameError} />
      </div>
      {formError ? (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      ) : null}
      <Button type="submit" className="self-start" disabled={pending}>
        {pending ? SETTINGS_COPY.familyNamePending : SETTINGS_COPY.familyNameSubmit}
      </Button>
    </form>
  );
}
