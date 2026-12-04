"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  CALENDAR_PATH,
  FAMILY_PATH,
  HOME_SCREEN_PATH,
  ONBOARDING_PATH,
  SETTINGS_PATH,
  invitePath,
} from "@/lib/auth/redirects";
import { fieldErrors } from "@/lib/auth/schemas";
import { FAMILY_COPY, INVITE_COPY, MEMBER_ERRORS } from "@/lib/copy";
import { createClient } from "@/lib/supabase/server";
import { isFamilyAvatarPath } from "./avatar-path";
import { leaveCase, type LeaveCase } from "./leave-case";
import type {
  AcceptFormState,
  ChildResult,
  FamilyFormState,
  InviteFormState,
  MemberActionResult,
  ProfileResult,
  RenameResult,
  RevokeResult,
} from "./form-state";
import { invitationErrorMessage } from "./invitation-outcome";
import { AVATAR_BUCKET } from "./limits";
import { memberErrorMessage } from "./member-outcome";
import { createFamilyOutcome } from "./outcome";
import {
  acceptInvitationSchema,
  childSchema,
  createFamilySchema,
  inviteSchema,
  leaveCaseSchema,
  memberIdSchema,
  myProfileSchema,
  ownColorSchema,
  renameFamilySchema,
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

/** An adult changes their own calendar color (own-row RLS update; never another adult's). */
export async function updateMyColor(input: unknown): Promise<RevokeResult> {
  const parsed = ownColorSchema.safeParse(input);
  if (!parsed.success) return { ok: false };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false };

  const { data, error } = await supabase
    .from("family_members")
    .update({ calendar_color: parsed.data.color })
    .eq("user_id", user.id)
    .eq("member_type", "adult")
    .select("id");
  if (error || !data?.length) return { ok: false };

  revalidatePath(FAMILY_PATH);
  return { ok: true };
}

/** Every screen that shows a member's name or photo, or the family's name. */
function revalidateFamilyScreens() {
  for (const path of [FAMILY_PATH, SETTINGS_PATH, CALENDAR_PATH, HOME_SCREEN_PATH]) revalidatePath(path);
}

/**
 * An adult edits their own name and photo (Settings). The name and photo live on their own
 * `family_members` row, which is what the family sees (own-row RLS update); the name is also
 * copied to `profiles.full_name`, which prefills onboarding and invites, so the two never drift.
 * The browser has already uploaded the photo, if any; here its path must be in this family's
 * folder. The old photo is removed once the new one is saved. A partial failure returns an
 * error, and submitting again is safe.
 */
export async function updateMyProfile(input: unknown): Promise<ProfileResult> {
  const parsed = myProfileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed) };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const familyId = user ? await callerFamilyId(supabase) : null;
  if (!user || !familyId) return { ok: false, formError: FAMILY_COPY.profileSaveFailed };
  const { name, avatarPath } = parsed.data;
  if (avatarPath !== undefined && !isFamilyAvatarPath(avatarPath, familyId)) {
    return { ok: false, fieldErrors: { avatarPath: FAMILY_COPY.photoUploadFailed } };
  }

  const { data: before } = await supabase
    .from("family_members")
    .select("avatar_url")
    .eq("user_id", user.id)
    .eq("member_type", "adult")
    .maybeSingle();

  const { data: member, error: memberError } = await supabase
    .from("family_members")
    .update({ member_name: name, ...(avatarPath !== undefined ? { avatar_url: avatarPath } : {}) })
    .eq("user_id", user.id)
    .eq("member_type", "adult")
    .select("id");
  if (memberError || !member?.length) return { ok: false, formError: FAMILY_COPY.profileSaveFailed };

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .update({ full_name: name })
    .eq("id", user.id)
    .select("id");
  if (profileError || !profile?.length) return { ok: false, formError: FAMILY_COPY.profileSaveFailed };

  if (avatarPath !== undefined && before?.avatar_url !== avatarPath) {
    await removePhoto(supabase, before?.avatar_url, familyId);
  }
  revalidateFamilyScreens();
  return { ok: true };
}

/**
 * The owner renames the family. RLS (families_update_owner, update grant on `name` only) lets
 * only the owner do it, so for anyone else zero rows change, which is reported as a failure.
 */
export async function renameFamily(input: unknown): Promise<RenameResult> {
  const parsed = renameFamilySchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed) };

  const supabase = await createClient();
  const familyId = await callerFamilyId(supabase);
  if (!familyId) return { ok: false, formError: FAMILY_COPY.renameFailed };

  const { data, error } = await supabase
    .from("families")
    .update({ name: parsed.data.name })
    .eq("id", familyId)
    .select("id");
  if (error || !data?.length) return { ok: false, formError: FAMILY_COPY.renameFailed };

  revalidateFamilyScreens();
  return { ok: true };
}

/**
 * The owner removes the other adult (remove_member RPC, D-05). The RPC checks the owner rule
 * and deletes the person's private and shared events; its refusals map to copy.
 */
export async function removeAdult(id: string): Promise<MemberActionResult> {
  const parsed = memberIdSchema.safeParse({ id });
  if (!parsed.success) return { ok: false, error: MEMBER_ERRORS.member_not_found };

  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_member", { member_id: parsed.data.id });
  if (error) return { ok: false, error: memberErrorMessage(error) };

  revalidatePath(FAMILY_PATH);
  return { ok: true };
}

/**
 * The caller leaves their family (leave_family RPC, D-05, D-15) and goes to onboarding. The
 * confirm the person saw named one of three cases; the case is recomputed here from fresh rows
 * and the action refuses when it changed (another adult left or joined since the page
 * rendered), so nothing irreversible happens without the matching warning. If they are the
 * only adult the family is deleted, so its photos are removed first (best effort: the bucket
 * holds only this family's folder), and only after the check passes. Returns only on failure.
 */
export async function leaveFamily(expected: LeaveCase): Promise<Extract<MemberActionResult, { ok: false }>> {
  const parsedCase = leaveCaseSchema.safeParse(expected);
  if (!parsedCase.success) return { ok: false, error: MEMBER_ERRORS.generic };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: MEMBER_ERRORS.generic };

  const { data: adults } = await supabase
    .from("family_members")
    .select("family_id, user_id")
    .eq("member_type", "adult");
  if (!adults) return { ok: false, error: MEMBER_ERRORS.generic };
  const mine = adults.find((adult) => adult.user_id === user.id);
  if (!mine) return { ok: false, error: MEMBER_ERRORS.not_family_adult };

  const { data: family } = await supabase
    .from("families")
    .select("created_by")
    .eq("id", mine.family_id)
    .maybeSingle();
  if (!family) return { ok: false, error: MEMBER_ERRORS.generic };

  const current = leaveCase({ viewerIsOwner: family.created_by === user.id, adultCount: adults.length });
  if (current !== parsedCase.data) {
    revalidatePath(FAMILY_PATH);
    return { ok: false, error: MEMBER_ERRORS.leave_case_changed };
  }

  if (current === "last") await removeFamilyPhotos(supabase, mine.family_id);

  const { error } = await supabase.rpc("leave_family");
  if (error) return { ok: false, error: memberErrorMessage(error) };

  revalidatePath(FAMILY_PATH);
  redirect(ONBOARDING_PATH);
}

/** Best effort: removes every photo in the family's folder of the private bucket. */
async function removeFamilyPhotos(supabase: Supabase, familyId: string) {
  try {
    const bucket = supabase.storage.from(AVATAR_BUCKET);
    const { data: files } = await bucket.list(familyId, { limit: 1000 });
    const paths = (files ?? []).map((file) => `${familyId}/${file.name}`);
    if (paths.length > 0) await bucket.remove(paths);
  } catch {
    // Ignored on purpose: the files are private, small, and unreachable once the family is gone.
  }
}
