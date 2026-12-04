import { createClient } from "@/lib/supabase/client";
import { FAMILY_COPY } from "@/lib/copy";
import { buildAvatarPath } from "./avatar-path";
import { AVATAR_BUCKET } from "./limits";

/**
 * Puts a photo straight from the browser into the family's folder of the private bucket (a server
 * action body is limited to 1 MiB). The caller has already checked the size and type with
 * `childPhotoSchema`. Returns the path to save, or the message to show.
 */
export async function uploadAvatarFile(
  familyId: string,
  file: File,
): Promise<{ path: string } | { error: string }> {
  const path = buildAvatarPath(familyId, file.type);
  const { error } = await createClient()
    .storage.from(AVATAR_BUCKET)
    .upload(path, file, { contentType: file.type });
  return error ? { error: FAMILY_COPY.photoUploadFailed } : { path };
}

/** Removes an uploaded photo again, after saving it failed. Best effort. */
export async function discardAvatar(path: string): Promise<void> {
  await createClient().storage.from(AVATAR_BUCKET).remove([path]);
}
