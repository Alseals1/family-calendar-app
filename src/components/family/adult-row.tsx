"use client";

import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FAMILY_COPY } from "@/lib/copy";
import { removeAdult } from "@/lib/family/actions";
import { MemberAvatar } from "./member-avatar";
import { OwnColorForm } from "./own-color-form";
import { cn } from "@/lib/utils";
import { RULED_ROW_CLASS } from "@/components/layout/section";

export type AdultRowMember = {
  id: string;
  name: string;
  color: string;
  isOwner: boolean;
  isMe: boolean;
  avatarUrl: string | null;
};

type Step = "view" | "recolor" | "confirm" | "removed";

/**
 * One adult. On your own row: Change color. On the other adult's row, for the owner only:
 * Remove, confirmed inline in a second step that says what gets deleted (D-05). Nobody sees
 * Remove on their own row: they use Leave family. The database enforces all of this too.
 */
export function AdultRow({ member, viewerIsOwner }: { member: AdultRowMember; viewerIsOwner: boolean }) {
  const labelId = useId();
  const [step, setStep] = useState<Step>("view");
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const canRemove = viewerIsOwner && !member.isMe;

  function confirmRemove() {
    startTransition(async () => {
      const result = await removeAdult(member.id);
      if (result.ok) {
        toast.success(FAMILY_COPY.adultRemovedToast);
        setStep("removed");
        return;
      }
      setError(result.error);
      setStep("view");
    });
  }

  if (step === "removed") return null;
  return (
    <li aria-labelledby={labelId} className={cn("flex flex-col gap-3", RULED_ROW_CLASS)}>
      <div className="flex min-h-11 flex-wrap items-center gap-3">
        <MemberAvatar name={member.name} color={member.color} avatarUrl={member.avatarUrl} />
        <span id={labelId} className="min-w-0 flex-1 break-words">
          {member.name}
        </span>
        {member.isOwner ? <span className="text-sm text-muted-foreground">{FAMILY_COPY.ownerLabel}</span> : null}
        {step === "confirm" ? (
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <p className="text-sm text-muted-foreground">{FAMILY_COPY.removeAdultPrompt}</p>
            <span className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => setStep("view")} disabled={pending}>
                {FAMILY_COPY.cancel}
              </Button>
              <Button type="button" variant="destructive" onClick={confirmRemove} disabled={pending}>
                {FAMILY_COPY.confirmRemove}
              </Button>
            </span>
          </div>
        ) : step === "recolor" ? null : member.isMe ? (
          <Button type="button" variant="outline" onClick={() => setStep("recolor")}>
            {FAMILY_COPY.changeColor}
          </Button>
        ) : canRemove ? (
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setError(undefined);
              setStep("confirm");
            }}
          >
            {FAMILY_COPY.removeAdult}
          </Button>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {step === "recolor" ? (
        <OwnColorForm
          currentColor={member.color}
          onDone={() => setStep("view")}
          onCancel={() => setStep("view")}
        />
      ) : null}
    </li>
  );
}
