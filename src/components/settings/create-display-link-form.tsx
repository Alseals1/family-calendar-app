"use client";

import { useState } from "react";
import { TextField } from "@/components/auth/text-field";
import { useValidatedAction } from "@/components/auth/use-validated-action";
import { Button } from "@/components/ui/button";
import { CopyLinkField } from "@/components/ui/copy-link-field";
import { ResponsiveDialog } from "@/components/ui/responsive-dialog";
import { DISPLAY_COPY } from "@/lib/copy";
import { createDisplayLink } from "@/lib/display/actions";
import { DISPLAY_LINK_IDLE_STATE, type DisplayLinkFormState } from "@/lib/display/form-state";
import { createDisplayLinkSchema } from "@/lib/display/schemas";

const LIMIT_HINT_ID = "display-link-limit";

/** Names a display and creates its link, which a dialog shows once. */
export function CreateDisplayLinkForm({ atLimit }: { atLimit: boolean }) {
  const [createdPath, setCreatedPath] = useState<string | null>(null);
  // The path goes to local state only, so closing the dialog leaves no copy of the token behind.
  const create = async (prev: DisplayLinkFormState, formData: FormData): Promise<DisplayLinkFormState> => {
    const next = await createDisplayLink(prev, formData);
    if (next.status !== "created") return next;
    setCreatedPath(next.path);
    return DISPLAY_LINK_IDLE_STATE;
  };
  const { state, formAction, pending, onSubmit, errors } = useValidatedAction<DisplayLinkFormState, "label">(
    create,
    createDisplayLinkSchema,
    DISPLAY_LINK_IDLE_STATE,
  );
  const failed = state.status === "error" ? state : undefined;
  const close = () => setCreatedPath(null);

  return (
    <>
      <form action={formAction} onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <TextField
          name="label"
          label={DISPLAY_COPY.labelLabel}
          autoComplete="off"
          defaultValue={failed?.label}
          error={errors.label}
          disabled={atLimit}
        />
        {failed?.formError ? (
          <p role="alert" className="text-sm text-destructive">
            {failed.formError}
          </p>
        ) : null}
        {atLimit ? (
          <p id={LIMIT_HINT_ID} className="text-sm text-muted-foreground">
            {DISPLAY_COPY.limitHint}
          </p>
        ) : null}
        <Button
          type="submit"
          disabled={pending || atLimit}
          aria-describedby={atLimit ? LIMIT_HINT_ID : undefined}
          className="self-start"
        >
          {pending ? DISPLAY_COPY.creating : DISPLAY_COPY.create}
        </Button>
      </form>
      <ResponsiveDialog
        open={createdPath !== null}
        onClose={close}
        title={DISPLAY_COPY.createdTitle}
        description={DISPLAY_COPY.createdIntro}
        footer={<Button onClick={close}>{DISPLAY_COPY.done}</Button>}
      >
        {createdPath ? (
          <CopyLinkField
            id="display-link"
            label={DISPLAY_COPY.linkLabel}
            url={`${window.location.origin}${createdPath}`}
            copyLabel={DISPLAY_COPY.copyLink}
            copiedLabel={DISPLAY_COPY.linkCopied}
          />
        ) : null}
        <p className="text-sm">{DISPLAY_COPY.linkWarning}</p>
      </ResponsiveDialog>
    </>
  );
}
