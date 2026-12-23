"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { FieldError } from "@/components/auth/field-error";
import { useBrowserTimeZone } from "@/components/events/use-browser-time-zone";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fieldErrors } from "@/lib/auth/schemas";
import { FEED_COPY } from "@/lib/copy";
import { addFeedAction } from "@/lib/feeds/actions";
import { addFeedSchemaFor } from "@/lib/feeds/schemas";

type Errors = Partial<Record<"name" | "url", string>>;

/**
 * Adds a calendar subscription: a name and the link. The shared schema checks both here and in the
 * action; a refused value stays in its field. `testOrigin` is null except on a local test site.
 */
export function AddFeedForm({ testOrigin }: { testOrigin: string | null }) {
  const id = useId();
  const timeZone = useBrowserTimeZone();
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const parsed = addFeedSchemaFor(testOrigin).safeParse({ name: data.get("name"), url: data.get("url") });
    setFormError(undefined);
    if (!parsed.success) {
      setErrors(fieldErrors(parsed));
      return;
    }
    setErrors({});
    startTransition(async () => {
      const result = await addFeedAction(parsed.data, timeZone);
      if (result.status === "ok") {
        toast.success(FEED_COPY.addedToast);
        form.reset();
        return;
      }
      if ("fieldErrors" in result) setErrors(result.fieldErrors);
      setFormError(result.formError);
    });
  }

  const nameId = `${id}-name`;
  const urlId = `${id}-url`;
  const urlHints = `${urlId}-hint ${urlId}-duplicate-hint`;
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={nameId}>{FEED_COPY.nameLabel}</Label>
        <Input
          id={nameId}
          name="name"
          autoComplete="off"
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? `${nameId}-error` : undefined}
        />
        <FieldError id={`${nameId}-error`} message={errors.name} />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={urlId}>{FEED_COPY.urlLabel}</Label>
        <Input
          id={urlId}
          name="url"
          type="url"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={errors.url ? true : undefined}
          aria-describedby={errors.url ? `${urlHints} ${urlId}-error` : urlHints}
        />
        <p id={`${urlId}-hint`} className="text-sm text-muted-foreground">
          {FEED_COPY.urlHint}
        </p>
        <p id={`${urlId}-duplicate-hint`} className="text-sm text-muted-foreground">
          {FEED_COPY.duplicateHint}
        </p>
        <FieldError id={`${urlId}-error`} message={errors.url} />
      </div>
      {formError ? (
        <p role="alert" className="flex items-start gap-2 text-sm text-destructive">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span className="min-w-0 break-words">{formError}</span>
        </p>
      ) : null}
      <Button type="submit" className="self-start" disabled={pending} aria-busy={pending || undefined}>
        {pending ? FEED_COPY.addPending : FEED_COPY.addSubmit}
      </Button>
    </form>
  );
}
