"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useBrowserTimeZone } from "@/components/events/use-browser-time-zone";
import { refreshStaleFeedsAction } from "@/lib/feeds/actions";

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
    refreshStaleFeedsAction(timeZone).then(
      ({ changed }) => {
        if (changed) router.refresh();
      },
      () => {
        // A feed that cannot be refreshed shows its error in Settings; the page carries on.
      },
    );
  }, [timeZone, router]);

  return null;
}
