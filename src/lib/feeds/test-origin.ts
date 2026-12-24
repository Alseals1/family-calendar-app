import { localTestOrigin } from "@/lib/local-test-origin";

/**
 * CALENDAR_FEED_TEST_ORIGIN (test-only, see .env.example): the one origin the feed URL checks and
 * the fetcher let through on a non-default port and a local address. Read on the server only; the
 * Settings page passes the result to the add form.
 */
export function testOriginFromEnv(env: Record<string, string | undefined> = process.env): string | null {
  return localTestOrigin("CALENDAR_FEED_TEST_ORIGIN", env);
}
