import { localTestOrigin } from "@/lib/local-test-origin";

// Where the sender may post (spec criterion 13). A device's push address comes from the browser, so
// it is untrusted: without this check an adult could make the server call any URL. The same hosts
// are in the push_devices_endpoint_check constraint.

const PUSH_HOSTS = ["push.apple.com", "fcm.googleapis.com", "push.services.mozilla.com", "notify.windows.com"];

export const PUSH_ENDPOINT_MAX = 1024;

/** PUSH_TEST_ORIGIN (test-only, see .env.example): a fake push service on this machine. */
export function pushTestOriginFromEnv(env: Record<string, string | undefined> = process.env): string | null {
  return localTestOrigin("PUSH_TEST_ORIGIN", env);
}

/** An https address on a known push service, or one on exactly `testOrigin`. */
export function isAllowedPushEndpoint(endpoint: string, testOrigin: string | null): boolean {
  if (endpoint.length > PUSH_ENDPOINT_MAX || /\s/.test(endpoint)) return false;
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  // The text must be the plain form of what was parsed: no credentials, no unusual spelling of the host.
  if (!endpoint.startsWith(`${url.origin}/`)) return false;
  if (testOrigin !== null && url.origin === testOrigin) return true;
  if (url.protocol !== "https:" || url.port !== "") return false;
  return PUSH_HOSTS.some((host) => url.hostname === host || url.hostname.endsWith(`.${host}`));
}
