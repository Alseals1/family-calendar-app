import { z } from "zod";
import { MEMBER_COLOR_HEXES } from "@/lib/colors/palette";
import { emailSchema } from "@/lib/auth/schemas";
import { FAMILY_COPY, INVITE_COPY } from "@/lib/copy";

// Limits match the database: families_name_length and family_members_member_name_length.
const NAME_MAX = 80;

const displayNameSchema = z
  .string({ error: FAMILY_COPY.displayNameRequired })
  .trim()
  .min(1, FAMILY_COPY.displayNameRequired)
  .max(NAME_MAX, FAMILY_COPY.displayNameTooLong);

const colorSchema = z.enum(MEMBER_COLOR_HEXES, { error: FAMILY_COPY.colorRequired });

export const createFamilySchema = z.object({
  familyName: z
    .string({ error: FAMILY_COPY.familyNameRequired })
    .trim()
    .min(1, FAMILY_COPY.familyNameRequired)
    .max(NAME_MAX, FAMILY_COPY.familyNameTooLong),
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

export type CreateFamilyInput = z.infer<typeof createFamilySchema>;
export type AcceptInvitationInput = z.infer<typeof acceptInvitationSchema>;
export type InviteInput = z.infer<typeof inviteSchema>;
