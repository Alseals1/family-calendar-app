import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { getSupabaseEnv } from "./env";

/**
 * Supabase client with no session and no cookies, for server code that answers a caller who is
 * not signed in. Two places use it, for the three functions `anon` may execute and nothing else:
 * the wall display, for `display_snapshot` (T34), and the reminder sender, for
 * `claim_due_reminders` and `forget_push_devices` (T24). In each, a token in the call is the
 * credential. A signed-in adult who opens a display link is still `anon` here, so the display can
 * never show more than the link allows. It uses the public anon key, never the service role.
 */
export function createAnonClient() {
  const { url, anonKey } = getSupabaseEnv();
  return createClient<Database>(url, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}
