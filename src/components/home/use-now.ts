import { useEffect, useState } from "react";

const MINUTE_MS = 60_000;

/**
 * The current time, refreshed on each minute boundary: a timeout to the next minute, then every 60
 * seconds. It is `null` until mounted, so nothing is drawn from the server's clock or the clock at
 * build time and nothing mismatches on hydration.
 */
export function useNow(): Date | null {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    const tick = () => setNow(new Date());
    tick();
    const timeout = setTimeout(() => {
      tick();
      interval = setInterval(tick, MINUTE_MS);
    }, MINUTE_MS - (Date.now() % MINUTE_MS));
    return () => {
      clearTimeout(timeout);
      clearInterval(interval);
    };
  }, []);
  return now;
}
