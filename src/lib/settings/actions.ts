"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { CALENDAR_PATH, SETTINGS_PATH } from "@/lib/auth/redirects";
import { fieldErrors } from "@/lib/auth/schemas";
import { VIEW_COOKIE, viewCookieOptions } from "@/lib/calendar/view";
import { SETTINGS_COPY } from "@/lib/copy";
import { createClient } from "@/lib/supabase/server";
import { getMyPreferences } from "./queries";
import { preferencesSchema } from "./schemas";

export type PreferencesResult =
  | { ok: true }
  | { ok: false; fieldErrors?: Partial<Record<"weekStartsOn" | "defaultView", string>>; formError?: string };

const FAILED: PreferencesResult = { ok: false, formError: SETTINGS_COPY.preferencesSaveFailed };

/**
 * Saves the caller's calendar preferences to their own `profiles` row (own-row RLS update, and a
 * column grant limited to these two columns). When the default view changed, the remembered
 * last view (T14's cookie) is set to the new one (D-16), so the change shows on the next visit;
 * saving the same view leaves the cookie alone.
 */
export async function updatePreferences(input: unknown): Promise<PreferencesResult> {
  const parsed = preferencesSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed) };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return FAILED;

  const before = await getMyPreferences(supabase);
  const { weekStartsOn, defaultView } = parsed.data;
  const { data, error } = await supabase
    .from("profiles")
    .update({ week_starts_on: weekStartsOn, default_view: defaultView })
    .eq("id", user.id)
    .select("id");
  if (error || !data?.length) return FAILED;

  if (defaultView !== before.defaultView) {
    (await cookies()).set(VIEW_COOKIE, defaultView, viewCookieOptions(process.env.NODE_ENV === "production"));
  }
  revalidatePath(SETTINGS_PATH);
  revalidatePath(CALENDAR_PATH);
  return { ok: true };
}
