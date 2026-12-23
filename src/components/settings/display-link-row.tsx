"use client";

import { useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { useBrowserTimeZone } from "@/components/events/use-browser-time-zone";
import { RULED_ROW_CLASS } from "@/components/layout/section";
import { Button } from "@/components/ui/button";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { DISPLAY_COPY } from "@/lib/copy";
import { revokeDisplayLink } from "@/lib/display/actions";
import { formatCreated, formatLastSeen } from "@/lib/display/link-times";
import type { DisplayLink } from "@/lib/display/queries";
import { cn } from "@/lib/utils";

/** One active display link, with Revoke behind an in-app confirm. */
export function DisplayLinkRow({ link, creatorName }: { link: DisplayLink; creatorName: string }) {
  const labelId = useId();
  const timeZone = useBrowserTimeZone();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function close() {
    setOpen(false);
    setError(null);
  }

  function revoke() {
    startTransition(async () => {
      const result = await revokeDisplayLink(link.id);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      toast.success(DISPLAY_COPY.revokedToast);
      close();
    });
  }

  return (
    <li aria-labelledby={labelId} className={cn("flex min-h-11 flex-wrap items-center gap-2", RULED_ROW_CLASS)}>
      <div className="min-w-0 flex-1">
        <p id={labelId} className="break-words font-medium">
          {link.label}
        </p>
        {/* Dates wait for the browser's zone, so the server's never shows. */}
        {timeZone ? (
          <p className="text-sm text-muted-foreground">
            <span className="block">{DISPLAY_COPY.createdBy(creatorName, formatCreated(link.createdAt, timeZone))}</span>
            <span className="block">
              {DISPLAY_COPY.lastSeen(
                link.lastSeenAt ? formatLastSeen(link.lastSeenAt, new Date(), timeZone) : DISPLAY_COPY.never,
              )}
            </span>
          </p>
        ) : null}
      </div>
      <Button
        type="button"
        variant="outline"
        aria-label={DISPLAY_COPY.revokeNamed(link.label)}
        onClick={() => setOpen(true)}
      >
        {DISPLAY_COPY.revoke}
      </Button>
      <ResponsiveDialog
        open={open}
        onClose={close}
        title={DISPLAY_COPY.revokeTitle(link.label)}
        footer={
          <>
            <Button variant="outline" onClick={close} disabled={pending}>
              {DISPLAY_COPY.cancel}
            </Button>
            <Button variant="destructive" onClick={revoke} disabled={pending}>
              {pending ? DISPLAY_COPY.revoking : DISPLAY_COPY.revoke}
            </Button>
          </>
        }
      >
        <p>{DISPLAY_COPY.revokeBody}</p>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
      </ResponsiveDialog>
    </li>
  );
}
