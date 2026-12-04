"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { CALENDAR_PATH, FAMILY_PATH, invitePath } from "@/lib/auth/redirects";
import { fieldErrors } from "@/lib/auth/schemas";
import { FAMILY_COPY, INVITE_COPY } from "@/lib/copy";
import { createClient } from "@/lib/supabase/server";
import { isFamilyAvatarPath } from "./avatar-path";
import type {
  AcceptFormState,
  ChildResult,
  FamilyFormState,
  InviteFormState,
  RevokeResult,
} from "./form-state";
import { invitationErrorMessage } from "./invitation-outcome";
import { AVATAR_BUCKET } from "./limits";
import { createFamilyOutcome } from "./outcome";
import {
  acceptInvitationSchema,
  childSchema,
  createFamilySchema,
  inviteSchema,
  memberIdSchema,
  revokeInvitationSchema,
  updateChildSchema,
} from "./schemas";

function text(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

export async function createFamily(
  _prev: FamilyFormState,
  formData: FormData,
): Promise<FamilyFormState> {
  const values = {
    familyName: text(formData, "familyName"),
    displayName: text(formData, "displayName"),
    color: text(formData, "color"),
  };
  const parsed = createFamilySchema.safeParse(values);
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed), ...values };

  const supabase = await createClient();
  const { error } = await supabase.rpc("create_family", {
    family_name: parsed.data.familyName,
    display_name: parsed.data.displayName,
    color: parsed.data.color,
  });

  // 23505 means the user already has a family, so they go on to the calendar. Supabase's
  // error text is never shown.
  if (createFamilyOutcome(error?.code ?? null) === "failed") {
    return { status: "error", formError: FAMILY_COPY.createFailed, ...values };
  }
  redirect(CALENDAR_PATH);
}

/**
 * Joins the family of the invitation in the link (accept_invitation RPC). The RPC checks the
 * caller's email, the invitation's state and the family size; its refusals map to copy.
 * The client toasts and navigates on `accepted`, so the toast outlives the navigation.
 */
export async function acceptInvitation(
  _prev: AcceptFormState,
  formData: FormData,
): Promise<AcceptFormState> {
  const values = { displayName: text(formData, "displayName"), color: text(formData, "color") };
  const parsed = acceptInvitationSchema.safeParse({ ...values, token: text(formData, "token") });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed), ...values };

  const supabase = await createClient();
  const { error } = await supabase.rpc("accept_invitation", {
    token: parsed.data.token,
    display_name: parsed.data.displayName,
    color: parsed.data.color,
  });
  if (error) return { status: "error", formError: invitationErrorMessage(error), ...values };

  // No revalidatePath: it would re-render this invite page as "already in a family" and
  // unmount the form before it can toast and navigate. /calendar and /family are dynamic.
  return { status: "accepted" };
}

/**
 * Creates an invite link for the other adult (create_invitation RPC). No email is sent
 * (D-02): the link is returned for the inviter to copy. The raw token is only in
 * `invitePath`; it is never logged or stored.
 */
export async function createInvitation(
  _prev: InviteFormState,
  formData: FormData,
): Promise<InviteFormState> {
  const email = text(formData, "email");
  const parsed = inviteSchema.safeParse({ email });
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed), email };

  const supabase = await createClient();
  const { data: token, error } = await supabase.rpc("create_invitation", { email: parsed.data.email });
  if (error || !token) {
    return { status: "error", formError: error ? invitationErrorMessage(error) : INVITE_COPY.genericError, email };
  }

  revalidatePath(FAMILY_PATH);
  return { status: "created", invitePath: invitePath(token), email: parsed.data.email };
}

/**
 * Revokes a pending invitation through the column-limited RLS update (status pending to
 * revoked, adults of the family only). Zero rows changed means it was not ours or not
 * pending any more, which is reported as a failure.
 */
export async function revokeInvitation(id: string): Promise<RevokeResult> {
  const parsed = revokeInvitationSchema.safeParse({ id });
  if (!parsed.success) return { ok: false };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("family_invitations")
    .update({ status: "revoked" })
    .eq("id", parsed.data.id)
    .eq("status", "pending")
    .select("id");
  if (error || !data?.length) return { ok: false };

  revalidatePath(FAMILY_PATH);
  return { ok: true };
}

type Supabase = Awaited<ReturnType<typeof createClient>>;

/** The caller's family id, from their own adult row (RLS). Null when signed out or in no family. */
async function callerFamilyId(supabase: Supabase): Promise<string | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("family_members")
    .select("family_id")
    .eq("user_id", user.id)
    .eq("member_type", "adult")
    .maybeSingle();
  return data?.family_id ?? null;
}

/** Best effort: a photo that cannot be removed is private, small and in the family's own folder. */
async function removePhoto(supabase: Supabase, path: string | null | undefined, familyId: string) {
  if (!path || !isFamilyAvatarPath(path, familyId)) return;
  try {
    await supabase.storage.from(AVATAR_BUCKET).remove([path]);
  } catch {
    // Ignored on purpose: see above.
  }
}

const PATH_NOT_YOURS: ChildResult = {
  ok: false,
  fieldErrors: { avatarPath: FAMILY_COPY.photoUploadFailed },
};

/**
 * Adds a child profile (any adult; RLS family_members_insert_child). The browser has already
 * uploaded the photo, if any, to the private bucket; here the path must be one of this
 * family's own, so a child can never point at another family's file.
 */
export async function createChild(input: unknown): Promise<ChildResult> {
  const parsed = childSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed) };

  const supabase = await createClient();
  const familyId = await callerFamilyId(supabase);
  if (!familyId) return { ok: false, formError: FAMILY_COPY.childSaveFailed };
  const { name, color, avatarPath } = parsed.data;
  if (avatarPath !== undefined && !isFamilyAvatarPath(avatarPath, familyId)) return PATH_NOT_YOURS;

  const { error } = await supabase.from("family_members").insert({
    family_id: familyId,
    user_id: null,
    member_type: "child",
    member_name: name,
    calendar_color: color,
    avatar_url: avatarPath ?? null,
  });
  if (error) return { ok: false, formError: FAMILY_COPY.childSaveFailed };

  revalidatePath(FAMILY_PATH);
  return { ok: true };
}

/** Edits a child's name, color and, when `avatarPath` is given, photo (the old photo is removed). */
export async function updateChild(input: unknown): Promise<ChildResult> {
  const parsed = updateChildSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed) };

  const supabase = await createClient();
  const familyId = await callerFamilyId(supabase);
  if (!familyId) return { ok: false, formError: FAMILY_COPY.childSaveFailed };
  const { id, name, color, avatarPath } = parsed.data;
  if (avatarPath !== undefined && !isFamilyAvatarPath(avatarPath, familyId)) return PATH_NOT_YOURS;

  const { data: before } = await supabase
    .from("family_members")
    .select("avatar_url")
    .eq("id", id)
    .eq("member_type", "child")
    .maybeSingle();

  const { data, error } = await supabase
    .from("family_members")
    .update({
      member_name: name,
      calendar_color: color,
      ...(avatarPath !== undefined ? { avatar_url: avatarPath } : {}),
    })
    .eq("id", id)
    .eq("member_type", "child")
    .select("id");
  if (error || !data?.length) return { ok: false, formError: FAMILY_COPY.childSaveFailed };

  if (avatarPath !== undefined && before?.avatar_url !== avatarPath) {
    await removePhoto(supabase, before?.avatar_url, familyId);
  }
  revalidatePath(FAMILY_PATH);
  return { ok: true };
}

/** Deletes a child (RLS family_members_delete_child) and, best effort, their photo. */
export async function deleteChild(id: string): Promise<RevokeResult> {
  const parsed = memberIdSchema.safeParse({ id });
  if (!parsed.success) return { ok: false };

  const supabase = await createClient();
  const familyId = await callerFamilyId(supabase);
  if (!familyId) return { ok: false };

  const { data: before } = await supabase
    .from("family_members")
    .select("avatar_url")
    .eq("id", parsed.data.id)
    .eq("member_type", "child")
    .maybeSingle();

  const { data, error } = await supabase
    .from("family_members")
    .delete()
    .eq("id", parsed.data.id)
    .eq("member_type", "child")
    .select("id");
  if (error || !data?.length) return { ok: false };

  await removePhoto(supabase, before?.avatar_url, familyId);
  revalidatePath(FAMILY_PATH);
  return { ok: true };
}
