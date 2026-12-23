"use client";

import { useEffect, useState } from "react";
import { backoffDelay, nextRefreshDelay } from "@/lib/display/refresh";
import type { DisplayData } from "@/lib/display/snapshot";
import { displayPath } from "@/lib/display/token";
import { displayWindow } from "@/lib/display/window";

const REQUEST_TIMEOUT_MS = 20_000;

export type DisplaySnapshot = {
  /** The last good answer. It stays when a later request fails. */
  data: DisplayData | null;
  updatedAt: Date | null;
  /** The last request failed. */
  failed: boolean;
  /** The link is revoked or was never real. Final: a link never comes back. */
  unavailable: boolean;
};

const EMPTY: DisplaySnapshot = { data: null, updatedAt: null, failed: false, unavailable: false };

/** The snapshot route's answer, or null when the link does not work. Throws on anything else. */
async function fetchSnapshot(token: string, timeZone: string, signal: AbortSignal): Promise<DisplayData | null> {
  const { start, end } = displayWindow(new Date(), timeZone);
  const query = new URLSearchParams({ from: start.toISOString(), to: end.toISOString() });
  const response = await fetch(`${displayPath(token)}/snapshot?${query}`, { cache: "no-store", signal });
  // Our own route, which validated the data. A proxy's error page fails to parse, or has no status.
  const body = (await response.json()) as { status?: string; data?: DisplayData };
  if (body.status === "unavailable") return null;
  if (body.status !== "ok" || !body.data) throw new Error("The snapshot was refused");
  return body.data;
}

/**
 * Loads the display's events and keeps them fresh: every 5 minutes, just after local midnight, when
 * the page is shown again and when the network returns. Failures back off and never lose the last
 * good answer. One timer at a time, because this page stays open for months.
 */
export function useDisplaySnapshot(token: string, timeZone: string | null): DisplaySnapshot {
  const [snapshot, setSnapshot] = useState(EMPTY);

  useEffect(() => {
    if (!timeZone) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let request: AbortController | null = null;
    let failures = 0;
    let stopped = false;

    async function load(zone: string) {
      if (stopped || request) return;
      clearTimeout(timer);
      const current = new AbortController();
      request = current;
      const timeout = setTimeout(() => current.abort(), REQUEST_TIMEOUT_MS);
      let delay: number;
      try {
        const data = await fetchSnapshot(token, zone, current.signal);
        if (stopped) return;
        if (!data) {
          stopped = true;
          setSnapshot({ ...EMPTY, unavailable: true });
          return;
        }
        failures = 0;
        const updatedAt = new Date();
        setSnapshot({ data, updatedAt, failed: false, unavailable: false });
        delay = nextRefreshDelay(updatedAt, zone);
      } catch {
        if (stopped) return;
        failures += 1;
        setSnapshot((last) => ({ ...last, failed: true }));
        delay = backoffDelay(failures);
      } finally {
        clearTimeout(timeout);
        request = null;
      }
      timer = setTimeout(() => void load(zone), delay);
    }

    const refresh = () => {
      if (document.visibilityState === "visible") void load(timeZone);
    };
    void load(timeZone);
    document.addEventListener("visibilitychange", refresh);
    window.addEventListener("online", refresh);
    return () => {
      stopped = true;
      clearTimeout(timer);
      request?.abort();
      document.removeEventListener("visibilitychange", refresh);
      window.removeEventListener("online", refresh);
    };
  }, [token, timeZone]);

  return snapshot;
}
