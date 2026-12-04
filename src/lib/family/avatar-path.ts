import { AVATAR_MIME_TYPES } from "./limits";

const EXTENSIONS: Record<(typeof AVATAR_MIME_TYPES)[number], string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const FAMILY_ID = new RegExp(`^${UUID}$`);

/** `<family id>/<new uuid>.<ext>`: the folder the bucket's policies check (MEM-4). */
export function buildAvatarPath(familyId: string, mime: string): string {
  const extension = EXTENSIONS[mime as keyof typeof EXTENSIONS];
  if (!extension) throw new Error(`Not an allowed photo type: ${mime}`);
  return `${familyId}/${crypto.randomUUID()}.${extension}`;
}

/** True only for a path made by buildAvatarPath, in this family's own folder. */
export function isFamilyAvatarPath(path: string, familyId: string): boolean {
  if (!FAMILY_ID.test(familyId)) return false;
  return new RegExp(`^${familyId}/${UUID}\\.(jpg|png|webp)$`).test(path);
}
