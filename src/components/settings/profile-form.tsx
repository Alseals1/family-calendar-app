"use client";

import { useId, useState, useTransition, type FormEvent } from "react";
import { toast } from "sonner";
import { FieldError } from "@/components/auth/field-error";
import { MemberAvatar } from "@/components/family/member-avatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { fieldErrors } from "@/lib/auth/schemas";
import { FAMILY_COPY, SETTINGS_COPY } from "@/lib/copy";
import { updateMyProfile } from "@/lib/family/actions";
import { AVATAR_MIME_TYPES } from "@/lib/family/limits";
import { childPhotoSchema, myProfileSchema } from "@/lib/family/schemas";
import { discardAvatar, uploadAvatarFile } from "@/lib/family/upload-avatar";

type ProfileFormProps = { familyId: string; name: string; color: string; avatarUrl: string | null };
type Errors = Partial<Record<"name" | "photo", string>>;

const ACCEPT = AVATAR_MIME_TYPES.join(",");

/**
 * The adult's own name and photo. The shared schemas check the name and photo here before
 * anything is uploaded; the photo then goes straight from the browser to the private bucket and
 * the action saves its path after checking it again. If saving fails, the upload is removed.
 */
export function ProfileForm({ familyId, name, color, avatarUrl }: ProfileFormProps) {
  const id = useId();
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string>();
  const [pending, startTransition] = useTransition();

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const parsed = myProfileSchema.safeParse({ name: new FormData(form).get("name") });
    // Read the file from the input itself, not from FormData.
    const photoInput = form.elements.namedItem("photo") as HTMLInputElement | null;
    const file = photoInput?.files?.[0];
    const photo = file ? childPhotoSchema.safeParse({ size: file.size, type: file.type }) : null;

    if (!parsed.success || (photo && !photo.success)) {
      setErrors({
        name: fieldErrors(parsed).name,
        photo: photo && !photo.success ? photo.error.issues[0]?.message : undefined,
      });
      return;
    }
    setErrors({});
    setFormError(undefined);

    startTransition(async () => {
      let avatarPath: string | undefined;
      if (file) {
        const uploaded = await uploadAvatarFile(familyId, file);
        if ("error" in uploaded) {
          setErrors({ photo: uploaded.error });
          return;
        }
        avatarPath = uploaded.path;
      }

      const result = await updateMyProfile({ name: parsed.data.name, ...(avatarPath ? { avatarPath } : {}) });
      if (!result.ok) {
        if (avatarPath) await discardAvatar(avatarPath);
        setErrors({ name: result.fieldErrors?.name, photo: result.fieldErrors?.avatarPath });
        setFormError(result.formError);
        return;
      }
      if (photoInput) photoInput.value = "";
      toast.success(SETTINGS_COPY.profileSavedToast);
    });
  }

  const nameId = `${id}-name`;
  const photoId = `${id}-photo`;
  return (
    <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
      <MemberAvatar name={name} color={color} avatarUrl={avatarUrl} />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={nameId}>{FAMILY_COPY.displayNameLabel}</Label>
        <Input
          id={nameId}
          name="name"
          autoComplete="name"
          defaultValue={name}
          aria-invalid={errors.name ? true : undefined}
          aria-describedby={errors.name ? `${nameId}-error` : undefined}
        />
        <FieldError id={`${nameId}-error`} message={errors.name} />
      </div>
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
      <Button type="submit" className="self-start" disabled={pending}>
        {pending ? SETTINGS_COPY.profilePending : SETTINGS_COPY.profileSubmit}
      </Button>
    </form>
  );
}
