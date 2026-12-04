"use client";

import { register } from "@/lib/auth/actions";
import { registerSchema } from "@/lib/auth/schemas";
import { AUTH_COPY } from "@/lib/copy";
import { Button } from "@/components/ui/button";
import { TextField } from "./text-field";
import { useValidatedAction } from "./use-validated-action";

/** `next` is an already validated invite path to return to after auth (safeNextPath). */
export function RegisterForm({ next }: { next?: string | null } = {}) {
  const { state, formAction, pending, onSubmit, errors } = useValidatedAction(
    register,
    registerSchema,
  );

  if (state.status === "sent") {
    return (
      <div className="flex flex-col gap-2" role="status">
        <h2 className="text-lg font-semibold">{AUTH_COPY.checkEmailTitle}</h2>
        <p className="text-sm text-muted-foreground">
          {AUTH_COPY.checkEmailBody} <strong className="text-foreground">{state.email}</strong>.
        </p>
      </div>
    );
  }

  const prefill = state.status === "error" ? state : undefined;
  return (
    <form action={formAction} onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      {next ? <input type="hidden" name="next" value={next} /> : null}
      <TextField
        name="fullName"
        label={AUTH_COPY.fullNameLabel}
        autoComplete="name"
        defaultValue={prefill?.fullName}
        error={errors.fullName}
      />
      <TextField
        name="email"
        label={AUTH_COPY.emailLabel}
        type="email"
        autoComplete="email"
        defaultValue={prefill?.email}
        error={errors.email}
      />
      <TextField
        name="password"
        label={AUTH_COPY.passwordLabel}
        type="password"
        autoComplete="new-password"
        error={errors.password}
      />
      {prefill?.formError ? (
        <p role="alert" className="text-sm text-destructive">
          {prefill.formError}
        </p>
      ) : null}
      <Button type="submit" width="full" disabled={pending}>
        {pending ? AUTH_COPY.registerPending : AUTH_COPY.registerSubmit}
      </Button>
    </form>
  );
}
