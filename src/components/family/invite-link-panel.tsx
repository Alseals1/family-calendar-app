"use client";

import { INVITE_COPY } from "@/lib/copy";
import { CopyLinkField } from "@/components/ui/copy-link-field";
import { cn } from "@/lib/utils";
import { PANEL_CLASS } from "@/components/layout/section";

/**
 * The new invite link, read-only, with a Copy button (D-02: the app sends no email). The
 * full URL uses this page's origin.
 */
export function InviteLinkPanel({ invitePath }: { invitePath: string }) {
  return (
    <div className={cn(PANEL_CLASS, "gap-2")}>
      <CopyLinkField
        id="invite-link"
        label={INVITE_COPY.linkLabel}
        url={`${window.location.origin}${invitePath}`}
        copyLabel={INVITE_COPY.copyLink}
        copiedLabel={INVITE_COPY.linkCopied}
      />
      <p className="text-sm text-muted-foreground">{INVITE_COPY.linkNote}</p>
    </div>
  );
}
