"use client";

import { useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { INVITE_COPY } from "@/lib/copy";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { PANEL_CLASS } from "@/components/layout/section";

/**
 * The new invite link, read-only, with a Copy button (D-02: the app sends no email). The
 * full URL uses this page's origin. If the clipboard is not available, the text is
 * selected so it can be copied by hand.
 */
export function InviteLinkPanel({ invitePath }: { invitePath: string }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);
  const url = `${window.location.origin}${invitePath}`;

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
      inputRef.current?.select();
    }
  }

  return (
    <div className={cn(PANEL_CLASS, "gap-2")}>
      <Label htmlFor="invite-link">{INVITE_COPY.linkLabel}</Label>
      <div className="flex gap-2">
        <Input
          ref={inputRef}
          id="invite-link"
          readOnly
          value={url}
          onFocus={(event) => event.currentTarget.select()}
        />
        <Button type="button" variant="outline" onClick={copy}>
          {copied ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
          {INVITE_COPY.copyLink}
        </Button>
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {copied ? INVITE_COPY.linkCopied : null}
      </p>
      <p className="text-sm text-muted-foreground">{INVITE_COPY.linkNote}</p>
    </div>
  );
}
