"use client";

import { Bell, BellOff, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { REMINDER_COPY } from "@/lib/copy";
import { turnOffReminders, turnOnReminders } from "@/lib/reminders/actions";
import { browserTimeZone, currentSubscription, readDeviceState, subscribe } from "@/lib/reminders/browser-device";
import type { DeviceState } from "@/lib/reminders/device-support";

const COPY = REMINDER_COPY.device;

/**
 * Whether this device shows reminders, and the one button that changes it (criterion 3). The browser
 * asks for permission only inside that click. The button stays in place while its label changes, and
 * is never `disabled` while it works, so the focus stays on it.
 */
export function DeviceReminders({ publicKey }: { publicKey: string }) {
  const [state, setState] = useState<DeviceState | "checking">("checking");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    let shown = true;
    readDeviceState()
      .catch((): DeviceState => "off")
      .then((next) => {
        if (shown) setState(next);
      });
    return () => {
      shown = false;
    };
  }, []);

  async function turnOn(): Promise<DeviceState> {
    // First, and with nothing awaited before it: a browser only asks inside the click.
    const permission = await Notification.requestPermission();
    if (permission !== "granted") return permission === "denied" ? "blocked" : "off";
    const subscription = await subscribe(publicKey);
    const result = await turnOnReminders({ endpoint: subscription.endpoint, timeZone: browserTimeZone() }).catch(() => null);
    if (result?.ok) return "on";
    await subscription.unsubscribe();
    throw new Error("register");
  }

  async function turnOff(): Promise<DeviceState> {
    const subscription = await currentSubscription();
    if (!subscription) return "off";
    const result = await turnOffReminders(subscription.endpoint);
    if (!result.ok) throw new Error("remove");
    // The server no longer wakes this device, so a failure here changes nothing for the adult.
    await subscription.unsubscribe().catch(() => false);
    return "off";
  }

  async function onClick() {
    if (busy) return;
    setBusy(true);
    setError(undefined);
    try {
      setState(await (state === "on" ? turnOff() : turnOn()));
    } catch {
      setError(REMINDER_COPY.deviceFailed);
    } finally {
      setBusy(false);
    }
  }

  const isOn = state === "on";
  const Icon = isOn ? Bell : BellOff;
  const idle = isOn ? COPY.turnOff : COPY.turnOn;
  const working = isOn ? COPY.turningOff : COPY.turningOn;
  return (
    <div className="flex flex-col gap-3 border-t border-border pt-4">
      <h3 className="text-sm font-semibold">{COPY.title}</h3>
      <div aria-live="polite" className="flex flex-col gap-2 text-sm">
        <p className="flex items-start gap-2">
          <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          <span>{COPY[state]}</span>
        </p>
        {error ? (
          <p className="flex items-start gap-2 text-destructive">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>{error}</span>
          </p>
        ) : null}
      </div>
      {state === "checking" || state === "on" || state === "off" ? (
        <Button
          variant="outline"
          className="self-start"
          disabled={state === "checking"}
          aria-busy={busy || undefined}
          onClick={onClick}
        >
          {busy ? working : idle}
        </Button>
      ) : null}
    </div>
  );
}
