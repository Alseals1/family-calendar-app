"use client";

import { useEffect, useRef } from "react";
import { toast } from "sonner";
import { TextField } from "@/components/auth/text-field";
import { useValidatedAction } from "@/components/auth/use-validated-action";
import { Button } from "@/components/ui/button";
import { changePassword } from "@/lib/auth/actions";
import { changePasswordSchema } from "@/lib/auth/schemas";
import { AUTH_COPY, SETTINGS_COPY } from "@/lib/copy";

/**
 * Change password for a signed-in user: the current password and a new one, both checked here
 * with the shared schema and again in the server action. On success the fields are cleared and
 * a toast says so; the user stays signed in.
 */
export function ChangePasswordForm() {
  const { state, formAction, pending, onSubmit, errors } = useValidatedAction(changePassword, changePasswordSchema);
  const formRef = useRef<HTMLFormElement>(null);
  const formError = state.status === "error" ? state.formError : undefined;

  // Each success is a new state object, so this runs once per change.
  useEffect(() => {
    if (state.status !== "changed") return;
    toast.success(SETTINGS_COPY.passwordChangedToast);
    formRef.current?.reset();
  }, [state]);

  return (
    <form ref={formRef} action={formAction} onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <TextField
        name="currentPassword"
        label={AUTH_COPY.currentPasswordLabel}
        type="password"
        autoComplete="current-password"
        error={errors.currentPassword}
      />
      <TextField
        name="password"
        label={AUTH_COPY.newPasswordLabel}
        type="password"
        autoComplete="new-password"
        error={errors.password}
      />
      {formError ? (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      ) : null}
      <Button type="submit" className="self-start" disabled={pending}>
        {pending ? SETTINGS_COPY.changePasswordPending : SETTINGS_COPY.changePasswordSubmit}
      </Button>
    </form>
  );
}
