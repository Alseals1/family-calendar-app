"use client";

import { useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { Button } from "./button";
import { Input } from "./input";
import { Label } from "./label";

type CopyLinkFieldProps = { id: string; label: string; url: string; copyLabel: string; copiedLabel: string };

/**
 * A read-only link with a Copy button. If the clipboard is not available, the text is selected so
 * it can be copied by hand.
 */
export function CopyLinkField({ id, label, url, copyLabel, copiedLabel }: CopyLinkFieldProps) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [copied, setCopied] = useState(false);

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
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <Input ref={inputRef} id={id} readOnly value={url} onFocus={(event) => event.currentTarget.select()} />
        <Button type="button" variant="outline" onClick={copy}>
          {copied ? <Check aria-hidden="true" className="size-4" /> : <Copy aria-hidden="true" className="size-4" />}
          {copyLabel}
        </Button>
      </div>
      <p role="status" className="text-sm text-muted-foreground">
        {copied ? copiedLabel : null}
      </p>
    </div>
  );
}
