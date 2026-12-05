"use client";

import { useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { FAMILY_COPY } from "@/lib/copy";
import { leaveFamily } from "@/lib/family/actions";
import { leaveCase } from "@/lib/family/leave-case";
import { PANEL_CLASS } from "@/components/layout/section";

type LeaveFamilyProps = { viewerIsOwner: boolean; adultCount: number; otherAdultName?: string };

/**
 * Leave family, for every adult. The inline confirm says in plain words which case applies
 * (D-15) before the person confirms: just leaving, handing the family to the other adult, or
 * deleting the family for good as its last adult. On success the action redirects to
 * onboarding, so this only has a failure to show.
 */
export function LeaveFamily({ viewerIsOwner, adultCount, otherAdultName = "" }: LeaveFamilyProps) {
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string>();
  const [pending, startTransition] = useTransition();
  const leaving = leaveCase({ viewerIsOwner, adultCount });
  const prompt =
    leaving === "last"
      ? FAMILY_COPY.leaveConfirm.last
      : leaving === "handover"
        ? FAMILY_COPY.leaveConfirm.handover(otherAdultName)
        : FAMILY_COPY.leaveConfirm.member;

  function confirm() {
    setError(undefined);
    startTransition(async () => {
      const result = await leaveFamily(leaving);
      setError(result.error);
    });
  }

  if (!confirming) {
    return (
      <Button type="button" variant="outline" className="self-start" onClick={() => setConfirming(true)}>
        {FAMILY_COPY.leaveFamily}
      </Button>
    );
  }
  return (
    <div className={PANEL_CLASS}>
      <p className="text-sm">{prompt}</p>
      <div className="flex gap-2">
        <Button type="button" variant="outline" onClick={() => setConfirming(false)} disabled={pending}>
          {FAMILY_COPY.cancel}
        </Button>
        <Button type="button" variant="destructive" onClick={confirm} disabled={pending}>
          {pending ? FAMILY_COPY.leavingFamily : FAMILY_COPY.confirmLeave}
        </Button>
      </div>
      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </div>
  );
}
