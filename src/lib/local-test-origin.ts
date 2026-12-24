// The guard behind the test-only origins (CALENDAR_FEED_TEST_ORIGIN, PUSH_TEST_ORIGIN; see
// .env.example): one origin a server-side fetch lets through on a local address, so the
// integration and e2e tests can serve it from 127.0.0.1. Honoured only when NEXT_PUBLIC_SITE_URL
// is a local address, so it can never open a guard on a deployed site.

const LOCAL_SITE_HOSTS = new Set(["localhost", "127.0.0.1"]);

export function localTestOrigin(
  name: "CALENDAR_FEED_TEST_ORIGIN" | "PUSH_TEST_ORIGIN",
  env: Record<string, string | undefined>,
): string | null {
  const raw = env[name];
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
