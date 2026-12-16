// CALENDAR_FEED_TEST_ORIGIN (test-only, see .env.example): the one origin the feed URL checks and
// the fetcher let through on a non-default port and a local address, so the integration and e2e
// tests can serve a feed from 127.0.0.1. Honoured only when NEXT_PUBLIC_SITE_URL is a local
// address, so it can never open the guard on a deployed site. Read on the server only; the
// Settings page passes the result to the add form.

const LOCAL_SITE_HOSTS = new Set(["localhost", "127.0.0.1"]);

export function testOriginFromEnv(env: Record<string, string | undefined> = process.env): string | null {
  const raw = env.CALENDAR_FEED_TEST_ORIGIN;
  const site = env.NEXT_PUBLIC_SITE_URL;
  if (!raw || !site) return null;
  try {
    if (!LOCAL_SITE_HOSTS.has(new URL(site).hostname)) return null;
    const origin = new URL(raw);
    if (origin.protocol !== "http:" && origin.protocol !== "https:") return null;
    return origin.origin;
  } catch {
    return null;
  }
}
