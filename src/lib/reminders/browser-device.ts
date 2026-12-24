import { REMINDERS_DEVICE_PATH, SERVICE_WORKER_PATH } from "@/lib/auth/redirects";
import { deviceState, isIosDevice, type DeviceState } from "./device-support";

// The browser side of "this device": the push subscription and what the server knows about it.
// Client only.

/** Tells the server this browser is still here, and returns whether reminders are on for it. */
export async function refreshDevice(): Promise<boolean> {
  const subscription = await currentSubscription();
  if (!subscription) return false;
  const response = await fetch(REMINDERS_DEVICE_PATH, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ endpoint: subscription.endpoint, timeZone: browserTimeZone() }),
  });
  if (!response.ok) return false;
  return ((await response.json()) as { on?: boolean }).on === true;
}

export function browserTimeZone(): string {
  return Intl.DateTimeFormat().resolvedOptions().timeZone;
}

export function hasPush(): boolean {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration("/");
  return (await registration?.pushManager.getSubscription()) ?? null;
}

export async function readDeviceState(): Promise<DeviceState> {
  const push = hasPush();
  const permission = push ? Notification.permission : null;
  return deviceState({
    hasPush: push,
    permission,
    isIos: isIosDevice(navigator.userAgent, navigator.maxTouchPoints),
    isStandalone: window.matchMedia?.("(display-mode: standalone)").matches ?? false,
    isRegistered: permission === "granted" ? await refreshDevice().catch(() => false) : false,
  });
}

/** A new subscription for this server's key. An old one may be another adult's, or for an old key. */
export async function subscribe(publicKey: string): Promise<PushSubscription> {
  await navigator.serviceWorker.register(SERVICE_WORKER_PATH);
  const { pushManager } = await navigator.serviceWorker.ready;
  await (await pushManager.getSubscription())?.unsubscribe();
  return pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
}

function keyBytes(publicKey: string): Uint8Array<ArrayBuffer> {
  const binary = atob(publicKey.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}
