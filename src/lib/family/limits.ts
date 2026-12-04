/** Phase 1: at most two adults per family (PRD FAM-6). The database enforces it too. */
export const MAX_ADULTS = 2;

/** Child photos (MEM-4). The private `avatars` bucket enforces the same size and types. */
export const AVATAR_BUCKET = "avatars";
export const AVATAR_MAX_BYTES = 1048576;
export const AVATAR_MIME_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
/** How long a signed photo URL lives. The page is rendered fresh on every visit. */
export const AVATAR_URL_TTL_SECONDS = 3600;
