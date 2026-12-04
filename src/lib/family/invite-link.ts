export type ShownInviteLink = { invitePath: string; email: string; toastId: string | number };

function normalize(email: string): string {
  return email.trim().toLowerCase();
}

/** The shown link after `revokedEmail` was revoked: null when it was this link's invitation. */
export function afterRevoke(link: ShownInviteLink | null, revokedEmail: string): ShownInviteLink | null {
  if (!link) return null;
  return normalize(link.email) === normalize(revokedEmail) ? null : link;
}
