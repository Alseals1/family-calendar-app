/** What this browser and the server report about reminders on this device. */
export type DeviceFacts = {
  /** The browser has service workers, push and notifications. Safari on an iPhone has them only on the Home Screen. */
  hasPush: boolean;
  /** `Notification.permission`, or null where there is none. */
  permission: NotificationPermission | null;
  isIos: boolean;
  /** Opened from the Home Screen, in its own window. */
  isStandalone: boolean;
  /** The server has this browser's push address for the signed-in adult and this sign-in. */
  isRegistered: boolean;
};

export type DeviceState = "on" | "off" | "blocked" | "install" | "unsupported";

/** Which of the states in Settings this device is in (criterion 3). */
export function deviceState(facts: DeviceFacts): DeviceState {
  if (!facts.hasPush) return facts.isIos && !facts.isStandalone ? "install" : "unsupported";
  if (facts.permission === "denied") return "blocked";
  return facts.permission === "granted" && facts.isRegistered ? "on" : "off";
}

/** iPhone or iPad. An iPad says it is a Mac, but a Mac has no touch screen. */
export function isIosDevice(userAgent: string, maxTouchPoints: number): boolean {
  return /iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1);
}
