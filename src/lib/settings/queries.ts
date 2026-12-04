import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { toCalendarView, toWeekStartsOn } from "./preferences";
import type { Preferences } from "./schemas";

export const DEFAULT_PREFERENCES: Preferences = { weekStartsOn: 0, defaultView: "month" };

/**
 * The caller's own calendar preferences, through the `get_my_preferences` RPC: no one else can
 * read the preference columns of `profiles`, the other adult included. Any error or missing row
 * gives the defaults, so a failure here never breaks the calendar.
 */
export async function getMyPreferences(supabase: SupabaseClient<Database>): Promise<Preferences> {
  const { data, error } = await supabase.rpc("get_my_preferences");
  const row = data?.[0];
  if (error || !row) return DEFAULT_PREFERENCES;
  return { weekStartsOn: toWeekStartsOn(row.week_starts_on), defaultView: toCalendarView(row.default_view) };
}
