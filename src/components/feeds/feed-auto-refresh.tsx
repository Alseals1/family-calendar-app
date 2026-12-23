"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useBrowserTimeZone } from "@/components/events/use-browser-time-zone";
import { FEEDS_REFRESH_STALE_PATH } from "@/lib/auth/redirects";

/** A request of its own, not a server action, so it never waits in line with the user's saves. */
async function refreshStaleFeeds(timeZone: string): Promise<boolean> {
  const response = await fetch(FEEDS_REFRESH_STALE_PATH, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ timeZone }),
  });
  if (!response.ok) return false;
  const { changed } = (await response.json()) as { changed: boolean };
  return changed;
}

/**
 * D-31: after Home or Calendar loads, refresh the viewer's own feeds that were not tried for
 * 6 hours, once per page load, after the page is on screen (the render never waits on a feed).
 * Reloads the server data only when something changed. Renders nothing.
 */
export function FeedAutoRefresh() {
  const router = useRouter();
  const timeZone = useBrowserTimeZone();
  const started = useRef(false);

  useEffect(() => {
    if (!timeZone || started.current) return;
    started.current = true;
    refreshStaleFeeds(timeZone).then(
      (changed) => {
        if (changed) router.refresh();
      },
      () => {
        // A feed that cannot be refreshed shows its error in Settings; the page carries on.
      },
    );
  }, [timeZone, router]);

  return null;
}
