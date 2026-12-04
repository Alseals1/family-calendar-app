import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const read = () => Intl.DateTimeFormat().resolvedOptions().timeZone;
const readOnServer = () => null;

/**
 * The browser's IANA time zone, or `null` on the server and during hydration. Render times only
 * when it is set, so the server's zone never leaks into the page and nothing mismatches.
 */
export function useBrowserTimeZone(): string | null {
  return useSyncExternalStore(subscribe, read, readOnServer);
}
