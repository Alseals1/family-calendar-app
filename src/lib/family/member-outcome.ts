import { MEMBER_ERRORS, type MemberErrorKey } from "@/lib/copy";

/**
 * The SQLSTATE each remove/leave RPC error is raised with
 * (supabase/migrations/*_remove_member_leave_family.sql). A message is trusted only with its
 * own code, so no other error text can pick a message.
 */
const ERROR_CODES: Record<MemberErrorKey, string> = {
  not_family_owner: "42501",
  not_family_adult: "42501",
  member_not_found: "P0001",
  member_not_adult: "P0001",
  cannot_remove_self: "P0001",
};

function isErrorKey(message: string): message is MemberErrorKey {
  return Object.hasOwn(ERROR_CODES, message);
}

/** The message to show for a remove or leave RPC error. Never Supabase's own text. */
export function memberErrorMessage(error: { code?: string; message?: string }): string {
  const { code, message } = error;
  if (message && isErrorKey(message) && ERROR_CODES[message] === code) {
    return MEMBER_ERRORS[message];
  }
  return MEMBER_ERRORS.generic;
}
