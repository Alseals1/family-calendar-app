"use client";

import { createInvitation } from "@/lib/family/actions";
import { INVITE_IDLE_STATE, type InviteFormState } from "@/lib/family/form-state";
import { inviteSchema } from "@/lib/family/schemas";
import { INVITE_COPY } from "@/lib/copy";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/auth/text-field";
import { useValidatedAction } from "@/components/auth/use-validated-action";
import { InviteLinkPanel } from "./invite-link-panel";
import { useInviteLink } from "./invite-link-context";

/** Invite the other adult by email; on success, show the link to copy. */
export function InviteForm() {
  const { link, show, hide } = useInviteLink();
  // Runs once for each submit that passes validation, so each created link toasts exactly once.
  const create = async (prev: InviteFormState, formData: FormData): Promise<InviteFormState> => {
    const next = await createInvitation(prev, formData);
    if (next.status === "created") show(next);
    else hide();
    return next;
  };
  const { state, formAction, pending, onSubmit, errors } = useValidatedAction<InviteFormState, "email">(
    create,
    inviteSchema,
    INVITE_IDLE_STATE,
  );

  const prefill = state.status === "error" ? state : undefined;
  return (
    <div className="flex flex-col gap-4">
      <form action={formAction} onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <TextField
          name="email"
          label={INVITE_COPY.emailLabel}
          type="email"
          autoComplete="off"
          defaultValue={prefill?.email}
          error={errors.email}
        />
        {prefill?.formError ? (
          <p role="alert" className="text-sm text-destructive">
            {prefill.formError}
          </p>
        ) : null}
        <Button type="submit" disabled={pending} className="self-start">
          {pending ? INVITE_COPY.invitePending : INVITE_COPY.inviteSubmit}
        </Button>
      </form>
      {link ? <InviteLinkPanel invitePath={link.invitePath} /> : null}
    </div>
  );
}
