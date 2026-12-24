import { AUTH_COPY } from "@/lib/copy";
import { DISPLAY_PREFIX } from "@/lib/display/token";

export const LOGIN_PATH = "/login";
export const REGISTER_PATH = "/register";
export const HOME_PATH = "/";
export const ONBOARDING_PATH = "/onboarding";
export const CALENDAR_PATH = "/calendar";
export const FAMILY_PATH = "/family";
export const HOME_SCREEN_PATH = "/home";
export const SETTINGS_PATH = "/settings";
export const CONFIRM_ERROR_PATH = "/login?error=confirm";
export const FORGOT_PASSWORD_PATH = "/forgot-password";
export const RESET_PASSWORD_PATH = "/reset-password";
export const RESET_LINK_ERROR_PATH = "/forgot-password?error=link";
export const FEEDS_REFRESH_STALE_PATH = "/api/feeds/refresh-stale";
export const REMINDERS_SEND_PATH = "/api/reminders/send";
export const REMINDERS_PENDING_PATH = "/api/reminders/pending";
export const REMINDERS_DEVICE_PATH = "/api/reminders/device";
export const SERVICE_WORKER_PATH = "/sw.js";
export const MANIFEST_PATH = "/manifest.webmanifest";
export const RESET_DONE_PATH = "/login?reset=done";

const AUTH_PREFIX = "/auth/";
export const INVITE_PREFIX = "/invite/";

/** The only return path login, register and email confirmation accept. Matched on the raw string. */
const SAFE_NEXT = /^\/invite\/[0-9a-f]{64}$/;

/**
 * Paths a signed-out visitor may open. Default-deny: everything else needs a session.
 * /invite/<token> is public (and not guest-only) so the invitee can land on it either way.
 * /display/<token> is public because a wall display has no login (T34).
 * The reminder sender is called by Postgres, which has no session: its one-time ticket is the
 * credential (T24). Browsers fetch the service worker and the manifest without a session; neither
 * holds anything personal.
 */
export function isPublicPath(pathname: string): boolean {
  return (
    isGuestOnlyPath(pathname) ||
    pathname === REMINDERS_SEND_PATH ||
    pathname === SERVICE_WORKER_PATH ||
    pathname === MANIFEST_PATH ||
    pathname.startsWith(AUTH_PREFIX) ||
    pathname.startsWith(INVITE_PREFIX) ||
    pathname.startsWith(DISPLAY_PREFIX)
  );
}

/** The page for an invitation link. */
export function invitePath(token: string): string {
  return `${INVITE_PREFIX}${token}`;
}

/**
 * A `next` value that is safe to redirect to after auth, or null. Only an invite page is
 * allowed, by an exact match with no decoding, so it can never point off-site.
 */
export function safeNextPath(value: string | null | undefined): string | null {
  return typeof value === "string" && SAFE_NEXT.test(value) ? value : null;
}

/**
 * Paths that make no sense once signed in. /reset-password is deliberately not here or in
 * the public list: it needs the session the recovery link creates.
 */
export function isGuestOnlyPath(pathname: string): boolean {
  return pathname === LOGIN_PATH || pathname === REGISTER_PATH || pathname === FORGOT_PASSWORD_PATH;
}

/** Where the proxy sends a request, or null to let it through. */
export function proxyRedirect(input: { pathname: string; isAuthenticated: boolean }): string | null {
  const { pathname, isAuthenticated } = input;
  if (!isAuthenticated) return isPublicPath(pathname) ? null : LOGIN_PATH;
  return isGuestOnlyPath(pathname) ? HOME_PATH : null;
}

/** The landing page for a signed-in user. */
export function postAuthPath(input: { hasFamily: boolean }): typeof CALENDAR_PATH | typeof ONBOARDING_PATH {
  return input.hasFamily ? CALENDAR_PATH : ONBOARDING_PATH;
}

/**
 * Where /auth/confirm sends a verified link. A reset link always goes to the reset form;
 * any other goes back to the invite it started from (a valid `next`), else the landing page.
 */
export function confirmSuccessPath(input: {
  type: string;
  hasFamily: boolean;
  next?: string | null;
}): string {
  if (input.type === "recovery") return RESET_PASSWORD_PATH;
  return safeNextPath(input.next) ?? postAuthPath({ hasFamily: input.hasFamily });
}

/** Where /auth/confirm sends a link that did not verify, by the raw `type` query value. */
export function confirmFailurePath(type: string | null): string {
  return type === "recovery" ? RESET_LINK_ERROR_PATH : CONFIRM_ERROR_PATH;
}

export function loginErrorMessage(code: string | undefined): string {
  if (code === "invalid_credentials") return AUTH_COPY.invalidCredentials;
  if (code === "email_not_confirmed") return AUTH_COPY.emailNotConfirmed;
  return AUTH_COPY.loginFailed;
}

/** Maps the `?error=` value on /login to a message, or null. */
export function confirmErrorMessage(param: string | undefined): string | null {
  return param === "confirm" ? AUTH_COPY.confirmInvalid : null;
}

/** Maps the `?error=` value on /forgot-password to a message, or null. */
export function resetLinkErrorMessage(param: string | undefined): string | null {
  return param === "link" ? AUTH_COPY.resetLinkInvalid : null;
}

/** Maps the `?reset=` value on /login to a notice, or null. */
export function loginNoticeMessage(param: string | undefined): string | null {
  return param === "done" ? AUTH_COPY.passwordResetDone : null;
}

/**
 * A reset request that Supabase rate-limits (429) only happens for an address that has an
 * account, so it is shown like a success. Any other error is a real failure.
 */
export function isNeutralResetRequestError(error: { status?: number } | null): boolean {
  return error?.status === 429;
}

/** Maps a Supabase `updateUser` error code to a field or form message. Never Supabase's text. */
export function updatePasswordError(code: string | undefined): { field: string } | { form: string } {
  if (code === "same_password") return { field: AUTH_COPY.samePassword };
  return { form: AUTH_COPY.resetFailed };
}
