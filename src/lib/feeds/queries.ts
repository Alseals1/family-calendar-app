import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { isFeedErrorKey, type FeedErrorKey } from "./errors";

// Reads for the Settings list. Never selects the URL: calendar_feed_sources is read only by
// refreshFeed and addFeed's duplicate check, for the subscriber (D-32).

export type FeedSummary = {
  id: string;
  name: string;
  createdBy: string;
  addedByName: string;
  lastRefreshedAt: string | null;
  lastError: FeedErrorKey | null;
  eventCount: number;
};

type FeedRow = {
  id: string;
  name: string;
  created_by: string;
  last_refreshed_at: string | null;
  last_error: string | null;
  event_count: number;
  profiles: { full_name: string } | null;
};

/** Every feed of the caller's family (RLS), oldest first, with the name of the adult who added it. */
export async function listFamilyFeeds(supabase: SupabaseClient<Database>): Promise<FeedSummary[]> {
  const { data, error } = await supabase
    .from("calendar_feeds")
    .select("id, name, created_by, last_refreshed_at, last_error, event_count, profiles(full_name)")
    .order("created_at");
  if (error) throw new Error(error.message);
  return ((data ?? []) as unknown as FeedRow[]).map((row) => ({
    id: row.id,
    name: row.name,
    createdBy: row.created_by,
    addedByName: row.profiles?.full_name ?? "",
    lastRefreshedAt: row.last_refreshed_at,
    lastError: isFeedErrorKey(row.last_error) ? row.last_error : null,
    eventCount: row.event_count,
  }));
}
