/** Every wall display URL starts here. Public: the token is the credential, not a session. */
export const DISPLAY_PREFIX = "/display/";

/** 32 random bytes as base64url without padding. The database makes it (create_display_link). */
const DISPLAY_TOKEN_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function isDisplayToken(value: string): boolean {
  return DISPLAY_TOKEN_PATTERN.test(value);
}

/** The page for a wall display link. */
export function displayPath(token: string): string {
  return `${DISPLAY_PREFIX}${token}`;
}
