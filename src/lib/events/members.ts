import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Tables } from "@/types/database";

export type AssignableMember = Pick<
  Tables<"family_members">,
  "id" | "user_id" | "member_name" | "member_type" | "calendar_color"
>;

/**
 * The adults and children an event can be assigned to: the caller's own family, adults first.
 * Row level security (`family_members_select_adult`) already limits the rows to that family.
 */
export async function listAssignableMembers(supabase: SupabaseClient<Database>): Promise<AssignableMember[]> {
  const { data, error } = await supabase
    .from("family_members")
    .select("id, user_id, member_name, member_type, calendar_color")
    .order("member_type")
    .order("created_at")
    .order("member_name");
  if (error) throw new Error(error.message);
  return data ?? [];
}
