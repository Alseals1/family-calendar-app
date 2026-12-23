import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { getSupabaseEnv } from "./env";

/**
 * Supabase client with no session and no cookies, for server code that answers a visitor who is
 * not signed in. Only the wall display uses it, for `display_snapshot`, the one function `anon` may
 * execute (T34). A signed-in adult who opens a display link is still `anon` here, so the display
 * can never show more than the link allows. It uses the public anon key, never the service role.
 */
export function createAnonClient() {
  const { url, anonKey } = getSupabaseEnv();
  return createClient<Database>(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
