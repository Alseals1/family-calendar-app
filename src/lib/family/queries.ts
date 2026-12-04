import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { AVATAR_BUCKET, AVATAR_URL_TTL_SECONDS } from "./limits";

export type MemberView = {
  id: string;
  name: string;
  color: string;
  isOwner: boolean;
  isMe: boolean;
  /** A signed URL for the photo, or null (initials are shown instead). */
  avatarUrl: string | null;
};

export type ChildView = { id: string; name: string; color: string; avatarUrl: string | null };

export type FamilyView = {
  id: string;
  name: string;
  members: MemberView[];
  children: ChildView[];
  viewerIsOwner: boolean;
  /** The viewer's own adult row, for changing their own color. */
  viewerMemberId: string | null;
};

/**
 * Signed URLs for private avatar paths, in one call. A path that cannot be signed (or any
 * failure) gives null for that path, so the person's initials show: never a page error.
 */
async function signAvatarUrls(
  supabase: SupabaseClient<Database>,
  paths: string[],
): Promise<Map<string, string>> {
  const urls = new Map<string, string>();
  if (paths.length === 0) return urls;
  const { data, error } = await supabase.storage
    .from(AVATAR_BUCKET)
    .createSignedUrls(paths, AVATAR_URL_TTL_SECONDS);
  if (error || !data) return urls;
  for (const entry of data) {
    if (entry.path && entry.signedUrl && !entry.error) urls.set(entry.path, entry.signedUrl);
  }
  return urls;
}

/**
 * The caller's family with its adults and children, or null when they have none. Reads
 * through RLS, so only the caller's own family is ever returned. The owner is
 * `families.created_by`.
 */
export async function getMyFamily(
  supabase: SupabaseClient<Database>,
  userId: string,
): Promise<FamilyView | null> {
  const { data: family, error } = await supabase
    .from("families")
    .select("id, name, created_by")
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!family) return null;

  const { data: rows, error: membersError } = await supabase
    .from("family_members")
    .select("id, member_name, calendar_color, user_id, member_type, avatar_url")
    .eq("family_id", family.id)
    .order("created_at");
  if (membersError) throw new Error(membersError.message);
  const all = rows ?? [];

  const urls = await signAvatarUrls(
    supabase,
    all.flatMap((m) => (m.avatar_url ? [m.avatar_url] : [])),
  );
  const urlFor = (path: string | null) => (path ? (urls.get(path) ?? null) : null);

  const adults = all.filter((m) => m.member_type === "adult");
  return {
    id: family.id,
    name: family.name,
    members: adults.map((m) => ({
      id: m.id,
      name: m.member_name,
      color: m.calendar_color,
      isOwner: m.user_id === family.created_by,
      isMe: m.user_id === userId,
      avatarUrl: urlFor(m.avatar_url),
    })),
    children: all
      .filter((m) => m.member_type === "child")
      .map((m) => ({ id: m.id, name: m.member_name, color: m.calendar_color, avatarUrl: urlFor(m.avatar_url) })),
    viewerIsOwner: family.created_by === userId,
    viewerMemberId: adults.find((m) => m.user_id === userId)?.id ?? null,
  };
}

export type PendingInvitation = { id: string; email: string };

/**
 * The family's pending, unexpired invitations, oldest first. Reads through RLS (adults of
 * the family only). Only the id and email are selected: the token hash never leaves the
 * database.
 */
export async function getPendingInvitations(
  supabase: SupabaseClient<Database>,
  familyId: string,
): Promise<PendingInvitation[]> {
  const { data, error } = await supabase
    .from("family_invitations")
    .select("id, invited_email")
    .eq("family_id", familyId)
    .eq("status", "pending")
    .gt("expires_at", new Date().toISOString())
    .order("created_at");
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({ id: row.id, email: row.invited_email }));
}
