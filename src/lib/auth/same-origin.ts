/**
 * Did the browser send this request from one of the app's own pages? Browsers put Origin on every
 * POST and a page cannot change it, so a missing or foreign one is refused. The host is the public
 * one when a proxy (Vercel) sits in front, the same rule Next applies to server actions.
 */
export function isSameOrigin(headers: Headers): boolean {
  const origin = headers.get("origin");
  const host = headers.get("x-forwarded-host") ?? headers.get("host");
  if (!origin || !host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}
