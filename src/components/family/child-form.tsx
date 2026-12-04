"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { FieldError } from "@/components/auth/field-error";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fieldErrors } from "@/lib/auth/schemas";
import { DEFAULT_MEMBER_COLOR } from "@/lib/colors/palette";
import { FAMILY_COPY } from "@/lib/copy";
import { createChild, updateChild } from "@/lib/family/actions";
import { buildAvatarPath } from "@/lib/family/avatar-path";
import type { ChildResult } from "@/lib/family/form-state";
import { AVATAR_BUCKET, AVATAR_MIME_TYPES } from "@/lib/family/limits";
import type { ChildView } from "@/lib/family/queries";
import { childPhotoSchema, childSchema } from "@/lib/family/schemas";
import { createClient } from "@/lib/supabase/client";
import { ColorPicker } from "./color-picker";

type Field = "name" | "color" | "photo";
type Errors = Partial<Record<Field, string>>;

type ChildFormProps = {
  familyId: string;
  /** Present when editing; absent when adding. */
  child?: ChildView;
  onDone?: () => void;
  onCancel?: () => void;
};

const ACCEPT = AVATAR_MIME_TYPES.join(",");

/** The server's field errors, with the photo path shown on the photo field. */
function serverErrors(result: Extract<ChildResult, { ok: false }>): Errors {
  const { name, color, avatarPath } = result.fieldErrors ?? {};
  return { name, color, photo: avatarPath };
}

/**
 * Adds or edits a child. The shared schemas check the name, color and photo here before
 * anything is uploaded; the photo then goes straight from the browser to the private bucket
 * (the server action body limit is below 1 MiB), and the action saves its path after
 * checking it again. If saving fails, the uploaded photo is removed again.
 */
export function ChildForm({ familyId, child, onDone, onCancel }: ChildFormProps) {
  const id = useId();
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    const parsed = childSchema.safeParse({ name: data.get("name"), color: data.get("color") });
    // Read the file from the input itself, not from FormData.
    const file = (form.elements.namedItem("photo") as HTMLInputElement | null)?.files?.[0];
    const photo = file ? childPhotoSchema.safeParse({ size: file.size, type: file.type }) : null;

    if (!parsed.success || (photo && !photo.success)) {
      const found = fieldErrors(parsed);
      setErrors({
        name: found.name,
        color: found.color,
        photo: photo && !photo.success ? photo.error.issues[0]?.message : undefined,
      });
      return;
    }
    setErrors({});
    setFormError(undefined);

    startTransition(async () => {
      const storage = createClient().storage.from(AVATAR_BUCKET);
      let avatarPath: string | undefined;
      if (file) {
        const path = buildAvatarPath(familyId, file.type);
        const { error } = await storage.upload(path, file, { contentType: file.type });
        if (error) {
          setErrors({ photo: FAMILY_COPY.photoUploadFailed });
          return;
        }
        avatarPath = path;
      }

      const input = {
        name: parsed.data.name,
        color: parsed.data.color,
        ...(avatarPath ? { avatarPath } : {}),
      };
      const result = child ? await updateChild({ ...input, id: child.id }) : await createChild(input);
      if (!result.ok) {
        if (avatarPath) await storage.remove([avatarPath]);
        setErrors(serverErrors(result));
        setFormError(result.formError);
        return;
      }
      toast.success(child ? FAMILY_COPY.childSavedToast : FAMILY_COPY.childAddedToast);
      onDone?.();
    });
  }

  const nameId = `${id}-name`;
  const photoId = `${id}-photo`;
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={nameId}>{FAMILY_COPY.childNameLabel}</Label>
        <Input
          id={nameId}
          name="name"
          autoComplete="off"
          defaultValue={child?.name}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? `${nameId}-error` : undefined}
        />
        <FieldError id={`${nameId}-error`} message={errors.name} />
      </div>
      <ColorPicker
        label={FAMILY_COPY.childColorLabel}
        defaultValue={child?.color ?? DEFAULT_MEMBER_COLOR}
        error={errors.color}
      />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={photoId}>{FAMILY_COPY.photoLabel}</Label>
        <Input
          id={photoId}
          name="photo"
          type="file"
          accept={ACCEPT}
          aria-invalid={errors.photo ? true : undefined}
          aria-describedby={`${photoId}-hint${errors.photo ? ` ${photoId}-error` : ""}`}
        />
        <p id={`${photoId}-hint`} className="text-sm text-muted-foreground">
          {FAMILY_COPY.photoHint}
        </p>
        <FieldError id={`${photoId}-error`} message={errors.photo} />
      </div>
      {formError ? (
        <p role="alert" className="text-sm text-destructive">
          {formError}
        </p>
      ) : null}
      <div className="flex gap-2">
        {onCancel ? (
          <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
            {FAMILY_COPY.cancel}
          </Button>
        ) : null}
        <Button type="submit" disabled={pending}>
          {pending ? FAMILY_COPY.savingChild : child ? FAMILY_COPY.saveChild : FAMILY_COPY.addChildSubmit}
        </Button>
      </div>
    </form>
  );
}
