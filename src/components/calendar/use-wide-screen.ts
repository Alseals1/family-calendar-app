import { useSyncExternalStore } from "react";
import { WIDE_MEDIA_QUERY } from "@/lib/calendar/month-layout";

const matches = () => typeof window.matchMedia === "function" && window.matchMedia(WIDE_MEDIA_QUERY).matches;
const onServer = () => false;

function subscribe(onChange: () => void) {
  if (typeof window.matchMedia !== "function") return () => {};
  const query = window.matchMedia(WIDE_MEDIA_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

/** True from Tailwind's `sm` breakpoint up. False on the server and during hydration. */
export function useWideScreen(): boolean {
  return useSyncExternalStore(subscribe, matches, onServer);
}
