"use client";

import { useEffect, useState } from "react";

const MINUTE_MS = 60_000;

/** The current time, updated on the minute. Each tick aims at the next minute, so it never drifts. */
export function useMinuteClock(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const wait = () => {
      timer = setTimeout(tick, MINUTE_MS - (Date.now() % MINUTE_MS));
    };
    const tick = () => {
      clearTimeout(timer);
      setNow(new Date());
      wait();
    };
    wait();
    // A tablet that slept has missed its ticks.
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, []);
  return now;
}
