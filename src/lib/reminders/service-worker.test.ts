// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";
import { REMINDER_COPY } from "@/lib/copy";

// public/sw.js is plain JavaScript that no bundler touches, so it runs here in its own context with
// fakes for what the browser gives a service worker.
const SOURCE = readFileSync(resolve(process.cwd(), "public/sw.js"), "utf8");
const ORIGIN = "https://family.example.test";

type Handler = (event: Record<string, unknown>) => void;

function load(fetchFake: (url: string, init: RequestInit) => Promise<unknown>, windows: Record<string, unknown>[] = []) {
  const handlers: Record<string, Handler> = {};
  const showNotification = vi.fn(async (title: string, options: Record<string, unknown>) => void [title, options]);
  const openWindow = vi.fn(async (url: string) => void url);
  const fetchMock = vi.fn(fetchFake);
  const timeout = vi.fn(() => new AbortController().signal);
  const self = {
    addEventListener: (type: string, handler: Handler) => (handlers[type] = handler),
    registration: { showNotification },
    clients: { matchAll: async () => windows, openWindow, claim: async () => {} },
    skipWaiting: async () => {},
    location: { origin: ORIGIN },
  };
  vm.runInNewContext(SOURCE, { self, fetch: fetchMock, URL, Intl, AbortSignal: { timeout }, JSON, Array, Promise });
  const fire = async (type: string, event: Record<string, unknown> = {}) => {
    let work: Promise<unknown> = Promise.resolve();
    handlers[type]({ ...event, waitUntil: (promise: Promise<unknown>) => (work = promise) });
    await work;
  };
  return { handlers, fire, showNotification, openWindow, fetchMock, timeout };
}

const answer = (body: unknown) => async () => ({ ok: true, json: async () => body });
const FALLBACK = [REMINDER_COPY.fallback, expect.objectContaining({ data: { url: "/home" } })];

describe("sw.js: push", () => {
  it("loads its own text as the signed-in adult and shows one notification each", async () => {
    const sw = load(
      answer({
        notifications: [
          { title: "Soccer practice, 4:00 PM", tag: "a:single", url: "/calendar?view=agenda&date=2026-06-03" },
          { title: "Today: 1 event", body: "Dentist, 10:00 AM", tag: "digest:2026-06-03", url: "/home" },
        ],
      }),
    );
    await sw.fire("push");
    const [url, init] = sw.fetchMock.mock.calls[0];
    expect(url).toBe("/api/reminders/pending");
    expect(init).toMatchObject({ method: "POST", credentials: "same-origin", redirect: "manual", cache: "no-store" });
    expect(JSON.parse(init.body as string)).toEqual({ timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    expect(sw.timeout).toHaveBeenCalledWith(8000);
    expect(sw.showNotification.mock.calls).toEqual([
      ["Soccer practice, 4:00 PM", expect.objectContaining({ tag: "a:single", data: { url: "/calendar?view=agenda&date=2026-06-03" } })],
      ["Today: 1 event", expect.objectContaining({ body: "Dentist, 10:00 AM", tag: "digest:2026-06-03" })],
    ]);
  });

  it.each([
    ["signed out (a redirect to the login page)", async () => ({ ok: false, type: "opaqueredirect" })],
    ["a server error", async () => ({ ok: false, status: 500 })],
    ["no network, or the 8 seconds are up", async () => Promise.reject(new Error("AbortError"))],
    ["an answer that is not JSON", async () => ({ ok: true, json: async () => Promise.reject(new Error("bad")) })],
    ["an empty list", answer({ notifications: [] })],
    ["an unexpected shape", answer(null)],
  ])("shows the plain line, once, for %s", async (_, reply) => {
    const sw = load(reply);
    await sw.fire("push");
    expect(sw.showNotification.mock.calls).toEqual([FALLBACK]);
  });
});

describe("sw.js: a tap", () => {
  const tap = (url: unknown) => ({ notification: { close: vi.fn(), data: { url } } });

  it("closes the notification and uses a window that is open", async () => {
    const client = { focus: vi.fn(async () => {}), navigate: vi.fn(async () => {}) };
    const sw = load(answer({}), [client]);
    const event = tap("/home");
    await sw.fire("notificationclick", event);
    expect(event.notification.close).toHaveBeenCalled();
    expect(client.focus).toHaveBeenCalled();
    expect(client.navigate).toHaveBeenCalledWith(`${ORIGIN}/home`);
    expect(sw.openWindow).not.toHaveBeenCalled();
  });

  it("opens a window when there is none, or when the open one cannot be moved", async () => {
    const none = load(answer({}));
    await none.fire("notificationclick", tap("/calendar?view=agenda&date=2026-06-03"));
    expect(none.openWindow).toHaveBeenCalledWith(`${ORIGIN}/calendar?view=agenda&date=2026-06-03`);
    const stuck = load(answer({}), [{ focus: async () => {}, navigate: async () => Promise.reject(new TypeError("not controlled")) }]);
    await stuck.fire("notificationclick", tap("/home"));
    expect(stuck.openWindow).toHaveBeenCalledWith(`${ORIGIN}/home`);
  });

  it.each(["https://example.test/x", "//example.test/x", "javascript:alert(1)", undefined])("never leaves the app (%s)", async (url) => {
    const sw = load(answer({}));
    await sw.fire("notificationclick", tap(url));
    expect(sw.openWindow).toHaveBeenCalledWith(`${ORIGIN}/home`);
  });
});

describe("sw.js: limits", () => {
  it("does not cache and does not sit between the app and the network", () => {
    expect(Object.keys(load(answer({})).handlers).sort()).toEqual(["activate", "install", "notificationclick", "push"]);
    expect(SOURCE).not.toMatch(/\bcaches\b/);
  });
});
