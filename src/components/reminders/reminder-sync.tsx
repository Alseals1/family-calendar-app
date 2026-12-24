"use client";

import { useEffect, useRef } from "react";
import { REMINDERS_DEVICE_PATH } from "@/lib/auth/redirects";

async function syncDevice(): Promise<void> {
  if (!("serviceWorker" in navigator) || !("Notification" in window) || Notification.permission !== "granted") return;
  const registration = await navigator.serviceWorker.getRegistration("/");
  const subscription = await registration?.pushManager?.getSubscription();
  if (!subscription) return;
  await fetch(REMINDERS_DEVICE_PATH, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      endpoint: subscription.endpoint,
      timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    }),
  });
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
