import { z } from "zod";
import { MEMBER_COLOR_HEXES } from "@/lib/colors/palette";
import { emailSchema } from "@/lib/auth/schemas";
import { FAMILY_COPY, INVITE_COPY } from "@/lib/copy";
import { AVATAR_MAX_BYTES, AVATAR_MIME_TYPES } from "./limits";

// Limits match the database: families_name_length and family_members_member_name_length.
const NAME_MAX = 80;

export const displayNameSchema = z
  .string({ error: FAMILY_COPY.displayNameRequired })
  .trim()
  .min(1, FAMILY_COPY.displayNameRequired)
  .max(NAME_MAX, FAMILY_COPY.displayNameTooLong);

export const colorSchema = z.enum(MEMBER_COLOR_HEXES, { error: FAMILY_COPY.colorRequired });

const familyNameSchema = z
  .string({ error: FAMILY_COPY.familyNameRequired })
  .trim()
  .min(1, FAMILY_COPY.familyNameRequired)
  .max(NAME_MAX, FAMILY_COPY.familyNameTooLong);

export const createFamilySchema = z.object({
  familyName: familyNameSchema,
  displayName: displayNameSchema,
  color: colorSchema,
});

/** An invitation link's token: 32 random bytes as lowercase hex (create_invitation). */
export const invitationTokenSchema = z
  .string({ error: INVITE_COPY.invalidLink })
  .regex(/^[0-9a-f]{64}$/, INVITE_COPY.invalidLink);

/** Accepting an invitation: the same name and color rules as creating a family. */
export const acceptInvitationSchema = z.object({
  token: invitationTokenSchema,
  displayName: displayNameSchema,
  color: colorSchema,
});

export const inviteSchema = z.object({ email: emailSchema });

export const revokeInvitationSchema = z.object({ id: z.uuid() });

/** A child's name: the same limits as an adult's display name, with child wording. */
const childNameSchema = z
  .string({ error: FAMILY_COPY.childNameRequired })
  .trim()
  .min(1, FAMILY_COPY.childNameRequired)
  .max(NAME_MAX, FAMILY_COPY.childNameTooLong);

/**
 * A child profile. `avatarPath` is where the browser put the photo in the avatars bucket;
 * the server action also checks it belongs to the caller's family folder.
 */
export const childSchema = z.object({
  name: childNameSchema,
  color: colorSchema,
  avatarPath: z.string().max(200).optional(),
});

export const updateChildSchema = childSchema.extend({ id: z.uuid() });

/** What the browser knows about a chosen photo, before it uploads anything. */
export const childPhotoSchema = z.object({
  size: z.number().max(AVATAR_MAX_BYTES, FAMILY_COPY.photoTooBig),
  type: z.enum(AVATAR_MIME_TYPES, { error: FAMILY_COPY.photoWrongType }),
});

/** Deleting a child, or removing an adult, by member id. */
export const memberIdSchema = z.object({ id: z.uuid() });

/** The leave case the person confirmed (D-15); the server checks it against fresh rows. */
export const leaveCaseSchema = z.enum(["member", "handover", "last"]);

/** The owner renaming the family. The database allows it for the owner only (families_update_owner). */
export const renameFamilySchema = z.object({ name: familyNameSchema });

/**
 * An adult editing their own name and photo (Settings). `avatarPath` is where the browser put
 * the photo in the avatars bucket; the server action also checks it is in the family's folder.
 */
export const myProfileSchema = z.object({
  name: displayNameSchema,
  avatarPath: z.string().max(200).optional(),
});

/** An adult changing their own calendar color. */
export const ownColorSchema = z.object({ color: colorSchema });

export type CreateFamilyInput = z.infer<typeof createFamilySchema>;
export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;
export type InviteInput = z.infer<typeof inviteSchema>;
export type RenameFamilyInput = z.infer<typeof renameFamilySchema>;
export type MyProfileInput = z.infer<typeof myProfileSchema>;
export type ChildInput = z.infer<typeof childSchema>;
export type UpdateChildInput = z.infer<typeof updateChildSchema>;
