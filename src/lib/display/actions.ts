"use server";

import { revalidatePath } from "next/cache";
import { SETTINGS_PATH } from "@/lib/auth/redirects";
import { fieldErrors } from "@/lib/auth/schemas";
import { DISPLAY_COPY } from "@/lib/copy";
import { createClient } from "@/lib/supabase/server";
import type { DisplayLinkFormState, RevokeDisplayLinkResult } from "./form-state";
import { displayLinkErrorMessage } from "./outcome";
import { createDisplayLinkSchema, revokeDisplayLinkSchema } from "./schemas";
import { displayPath } from "./token";

/**
 * Makes a wall display link for the caller's family (create_display_link RPC). The path holds the
 * raw token, which exists only in this answer: the database keeps its hash. Never log it.
 */
export async function createDisplayLink(
  _prev: DisplayLinkFormState,
  formData: FormData,
): Promise<DisplayLinkFormState> {
  const value = formData.get("label");
  const label = typeof value === "string" ? value : "";
  const parsed = createDisplayLinkSchema.safeParse({ label });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed), label };

  const supabase = await createClient();
  const { data: token, error } = await supabase.rpc("create_display_link", { p_label: parsed.data.label });
  if (error || !token) {
    return { status: "error", formError: displayLinkErrorMessage(error ?? {}), label };
  }

  revalidatePath(SETTINGS_PATH);
  return { status: "created", path: displayPath(token) };
}

/** Stops a link. Any adult of the family may (revoke_display_link RPC). */
export async function revokeDisplayLink(id: string): Promise<RevokeDisplayLinkResult> {
  const parsed = revokeDisplayLinkSchema.safeParse({ id });
  if (!parsed.success) return { ok: false, error: DISPLAY_COPY.genericError };

  const supabase = await createClient();
  const { error } = await supabase.rpc("revoke_display_link", { p_id: parsed.data.id });
  if (error) return { ok: false, error: displayLinkErrorMessage(error) };

  revalidatePath(SETTINGS_PATH);
  return { ok: true };
}
