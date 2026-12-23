import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

export type DisplayLink = {
  id: string;
  label: string;
  /** The user id of the adult who made it, or null when that account is gone. */
  createdBy: string | null;
  createdAt: string;
  lastSeenAt: string | null;
};

/**
 * The family's active wall display links, oldest first. Reads through RLS (adults of the family
 * only). The columns are named because `token_hash` has no select grant, so `*` would fail.
 */
export async function listDisplayLinks(supabase: SupabaseClient<Database>): Promise<DisplayLink[]> {
  const { data, error } = await supabase
    .from("display_links")
    .select("id, label, created_by, created_at, last_seen_at")
    .is("revoked_at", null)
    .order("created_at");
  if (error) throw new Error(error.message);
  return (data ?? []).map((row) => ({
    id: row.id,
    label: row.label,
    createdBy: row.created_by,
    createdAt: row.created_at,
    lastSeenAt: row.last_seen_at,
  }));
}
