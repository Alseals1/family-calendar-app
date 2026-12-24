"use client";

import { useEffect, useRef } from "react";
import { refreshDevice } from "@/lib/reminders/browser-device";

async function syncDevice(): Promise<void> {
  if (!("serviceWorker" in navigator) || !("Notification" in window) || Notification.permission !== "granted") return;
  await refreshDevice();
}

/**
 * Once per page load, when reminders are on in this browser, tells the server that the device is
 * still here, on which sign-in and in which time zone. This is what resumes reminders after the same
 * adult signs in again (criterion 17). It never asks for permission and never turns a device on.
 * Renders nothing.
 */
export function ReminderSync() {
  const started = useRef(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    // A failed request changes nothing on screen; the next page load tries again.
    syncDevice().catch(() => {});
  }, []);
  return null;
}
