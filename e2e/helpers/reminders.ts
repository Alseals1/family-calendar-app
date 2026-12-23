import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { runLocalSql } from "../../tests/integration/helpers/local-sql";
import { supabaseEnv } from "./api";

// Reminders (T24, #79). No test can get a real push address: subscribing needs the browser vendor's
// service. So the subscription is faked in the page, and everything around it is real.

type Permission = "default" | "granted" | "denied";

/**
 * Fakes the push subscription, which is kept across reloads. With `permission`, also fakes the
 * notification permission and the service worker, for the browser that has neither (Playwright's
 * default headless shell).
 */
export async function fakePush(page: Page, options: { permission?: Permission } = {}): Promise<string> {
  const endpoint = `https://web.push.apple.com/e2e/${randomUUID()}`;
  await page.addInitScript(
    ({ endpoint, permission }) => {
      const KEY = "e2e-push";
      const subscription = {
        endpoint,
        unsubscribe: async () => (localStorage.removeItem(KEY), true),
      };
      const pushManager = {
        getSubscription: async () => (localStorage.getItem(KEY) ? subscription : null),
        subscribe: async () => (localStorage.setItem(KEY, "on"), subscription),
      };
      if (permission === undefined) {
        PushManager.prototype.getSubscription = pushManager.getSubscription as never;
        PushManager.prototype.subscribe = pushManager.subscribe as never;
        return;
      }
      const read = () => localStorage.getItem("e2e-permission") ?? permission;
      Object.defineProperty(Notification, "permission", { get: read });
      Notification.requestPermission = async () => {
        if (read() === "default") localStorage.setItem("e2e-permission", "granted");
        return read() as NotificationPermission;
      };
      const registration = { pushManager };
      Object.defineProperty(navigator, "serviceWorker", {
        value: { register: async () => registration, getRegistration: async () => registration, ready: Promise.resolve(registration) },
      });
    },
    { endpoint, permission: options.permission },
  );
  return endpoint;
}

/** Writes an alert for an event to the log, as the sender does just before it wakes the devices. */
export function logAlert(eventId: string): void {
  if (!/^[0-9a-f-]{36}$/.test(eventId)) throw new Error(`Not a uuid: ${eventId}`);
  process.env.NEXT_PUBLIC_SUPABASE_URL ??= supabaseEnv().url;
  runLocalSql(`
    insert into private.reminder_alerts (user_id, member_id, kind, root_event_id, due_at)
    select m.user_id, m.id, 'event', e.id, now()
      from public.events e
      join public.family_members m on m.family_id = e.family_id and m.user_id = e.created_by
     where e.id = '${eventId}';
  `);
}
