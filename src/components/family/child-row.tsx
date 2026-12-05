"use client";

import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { FAMILY_COPY } from "@/lib/copy";
import { deleteChild } from "@/lib/family/actions";
import type { ChildView } from "@/lib/family/queries";
import { ChildForm } from "./child-form";
import { MemberAvatar } from "./member-avatar";
import { cn } from "@/lib/utils";
import { RULED_ROW_CLASS } from "@/components/layout/section";

type Step = "view" | "edit" | "confirm" | "failed" | "deleted";

/** One child: Edit opens the form inline, Delete asks to confirm in a second step. */
export function ChildRow({ familyId, child }: { familyId: string; child: ChildView }) {
  const labelId = useId();
  const [step, setStep] = useState<Step>("view");
  const [pending, startTransition] = useTransition();

  function confirmDelete() {
    startTransition(async () => {
      const { ok } = await deleteChild(child.id);
      if (ok) toast.success(FAMILY_COPY.childDeletedToast);
      setStep(ok ? "deleted" : "failed");
    });
  }

  if (step === "deleted") return null;
  return (
    <li aria-labelledby={labelId} className={cn("flex flex-col gap-3", RULED_ROW_CLASS)}>
      <div className="flex min-h-11 flex-wrap items-center gap-3">
        <MemberAvatar name={child.name} color={child.color} avatarUrl={child.avatarUrl} />
        <span id={labelId} className="min-w-0 flex-1 break-words">
          {child.name}
        </span>
        {step === "confirm" ? (
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:items-center">
            <p className="text-sm text-muted-foreground">{FAMILY_COPY.deleteChildPrompt}</p>
            <span className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => setStep("view")} disabled={pending}>
                {FAMILY_COPY.cancel}
              </Button>
              <Button type="button" variant="destructive" onClick={confirmDelete} disabled={pending}>
                {FAMILY_COPY.confirmDelete}
              </Button>
            </span>
          </div>
        ) : step === "edit" ? null : (
          <span className="flex gap-2">
            <Button type="button" variant="outline" onClick={() => setStep("edit")}>
              {FAMILY_COPY.editChild}
            </Button>
            <Button type="button" variant="outline" onClick={() => setStep("confirm")}>
              {FAMILY_COPY.deleteChild}
            </Button>
          </span>
        )}
      </div>
      {step === "failed" ? (
        <p role="alert" className="text-sm text-destructive">
          {FAMILY_COPY.childDeleteFailed}
        </p>
      ) : null}
      {step === "edit" ? (
        <ChildForm
          familyId={familyId}
          child={child}
          onDone={() => setStep("view")}
          onCancel={() => setStep("view")}
        />
      ) : null}
    </li>
  );
}
