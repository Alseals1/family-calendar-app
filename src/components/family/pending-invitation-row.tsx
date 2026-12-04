"use client";

import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { revokeInvitation } from "@/lib/family/actions";
import type { PendingInvitation } from "@/lib/family/queries";
import { INVITE_COPY } from "@/lib/copy";
import { Button } from "@/components/ui/button";
import { useInviteLink } from "./invite-link-context";

type Step = "idle" | "confirm" | "failed" | "revoked";

/** One pending invitation with Revoke, confirmed inline in a second step (no browser confirm). */
export function PendingInvitationRow({ invitation }: { invitation: PendingInvitation }) {
  const labelId = useId();
  const [step, setStep] = useState<Step>("idle");
  const [pending, startTransition] = useTransition();
  const { revoked } = useInviteLink();

  function confirm() {
    startTransition(async () => {
      const { ok } = await revokeInvitation(invitation.id);
      if (ok) {
        toast.success(INVITE_COPY.revokedToast);
        revoked(invitation.email);
      }
      setStep(ok ? "revoked" : "failed");
    });
  }

  if (step === "revoked") return null;
  return (
    <li aria-labelledby={labelId} className="flex min-h-11 flex-wrap items-center gap-2 px-4 py-2">
      <span id={labelId} className="min-w-0 flex-1 break-all">
        {invitation.email}
      </span>
      {step === "confirm" ? (
        <span className="flex gap-2">
          <Button type="button" variant="outline" onClick={() => setStep("idle")} disabled={pending}>
            {INVITE_COPY.cancel}
          </Button>
          <Button type="button" onClick={confirm} disabled={pending}>
            {INVITE_COPY.confirmRevoke}
          </Button>
        </span>
      ) : (
        <Button type="button" variant="outline" onClick={() => setStep("confirm")}>
          {INVITE_COPY.revoke}
        </Button>
      )}
      {step === "failed" ? (
        <p role="alert" className="w-full text-sm text-destructive">
          {INVITE_COPY.revokeFailed}
        </p>
      ) : null}
    </li>
  );
}
