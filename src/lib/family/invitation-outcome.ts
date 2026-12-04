import { INVITE_COPY, type InvitationErrorKey } from "@/lib/copy";

/**
 * The SQLSTATE each invitation RPC error is raised with (supabase/migrations/*_invitation_rpcs.sql).
 * A message is trusted only with its own code, so no other error text can pick a message.
 */
const ERROR_CODES: Record<InvitationErrorKey, string> = {
  invitation_not_found: "P0001",
  invitation_wrong_email: "P0001",
  invitation_used: "P0001",
  invitation_revoked: "P0001",
  invitation_expired: "P0001",
  already_in_family: "P0001",
  family_full: "P0001",
  already_member: "P0001",
  invalid_email: "22023",
  not_family_adult: "42501",
};

function isErrorKey(message: string): message is InvitationErrorKey {
  return Object.hasOwn(ERROR_CODES, message);
}

/** The message to show for an invitation RPC error. Never Supabase's own text. */
export function invitationErrorMessage(error: { code?: string; message?: string }): string {
  const { code, message } = error;
  if (message && isErrorKey(message) && ERROR_CODES[message] === code) {
    return INVITE_COPY.errors[message];
  }
  return INVITE_COPY.genericError;
}
