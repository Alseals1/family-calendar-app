"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { acceptInvitation } from "@/lib/family/actions";
import { ACCEPT_IDLE_STATE, type AcceptFormState } from "@/lib/family/form-state";
import { acceptInvitationSchema } from "@/lib/family/schemas";
import { CALENDAR_PATH } from "@/lib/auth/redirects";
import { DEFAULT_MEMBER_COLOR } from "@/lib/colors/palette";
import { FAMILY_COPY, INVITE_COPY } from "@/lib/copy";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/auth/text-field";
import { useValidatedAction } from "@/components/auth/use-validated-action";
import { ColorPicker } from "./color-picker";

type AcceptField = "token" | "displayName" | "color";

type AcceptInvitationFormProps = { token: string; defaultDisplayName: string };

/** Accept an invitation: how the new adult appears on the calendar, then join. */
export function AcceptInvitationForm({ token, defaultDisplayName }: AcceptInvitationFormProps) {
  const router = useRouter();
  const { state, formAction, pending, onSubmit, errors } = useValidatedAction<
    AcceptFormState,
    AcceptField
  >(acceptInvitation, acceptInvitationSchema, ACCEPT_IDLE_STATE);

  const accepted = state.status === "accepted";
  useEffect(() => {
    if (!accepted) return;
    toast.success(INVITE_COPY.acceptedToast);
    router.replace(CALENDAR_PATH);
  }, [accepted, router]);

  const prefill = state.status === "error" ? state : undefined;
  return (
    <form action={formAction} onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <input type="hidden" name="token" value={token} />
      <TextField
        name="displayName"
        label={FAMILY_COPY.displayNameLabel}
        autoComplete="name"
        defaultValue={prefill?.displayName ?? defaultDisplayName}
        error={errors.displayName}
      />
      <ColorPicker defaultValue={prefill?.color ?? DEFAULT_MEMBER_COLOR} error={errors.color} />
      {prefill?.formError ? (
        <p role="alert" className="text-sm text-destructive">
          {prefill.formError}
        </p>
      ) : null}
      <Button type="submit" width="full" disabled={pending || accepted}>
        {pending || accepted ? INVITE_COPY.acceptPending : INVITE_COPY.acceptSubmit}
      </Button>
    </form>
  );
}
