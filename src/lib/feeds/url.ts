// Feed URLs (spec criterion 12): http or https on the default port, no user name or password,
// at most 2,048 characters. `webcal://` (and `webcals://`) is the same feed over https.

export const FEED_URL_MAX = 2048;

const WEBCAL = /^webcals?:\/\//i;

export function normalizeFeedUrl(raw: string): string {
  const trimmed = raw.trim();
  return WEBCAL.test(trimmed) ? trimmed.replace(WEBCAL, "https://") : trimmed;
}

export type FeedUrlResult = { ok: true; url: URL } | { ok: false; error: "invalid_url" };

const INVALID: FeedUrlResult = { ok: false, error: "invalid_url" };

/**
 * Checks a URL the way the fetcher will, without resolving it. Never echoes the URL back.
 * `testOrigin` (test-origin.ts) is the one origin allowed on a non-default port.
 */
export function validateFeedUrl(raw: string, testOrigin: string | null = null): FeedUrlResult {
  const normalized = normalizeFeedUrl(raw);
  if (normalized.length === 0 || normalized.length > FEED_URL_MAX) return INVALID;
  let url: URL;
  try {
    url = new URL(normalized);
  } catch {
    return INVALID;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return INVALID;
  if (url.username !== "" || url.password !== "") return INVALID;
  // The URL parser drops a default port, so any port left is not 80 (http) or 443 (https).
  if (url.port !== "" && url.origin !== testOrigin) return INVALID;
  if (url.hostname === "") return INVALID;
  return { ok: true, url };
}
