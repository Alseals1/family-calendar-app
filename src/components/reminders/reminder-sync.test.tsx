import { act, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ReminderSync } from "./reminder-sync";

const fetchMock = vi.fn();
const register = vi.fn();
const requestPermission = vi.fn();
const subscribe = vi.fn();

function browser({ permission, subscription }: { permission: string; subscription: { endpoint: string } | null }) {
  vi.stubGlobal("Notification", { permission, requestPermission });
  vi.stubGlobal("navigator", {
    serviceWorker: {
      register,
      getRegistration: async () => ({ pushManager: { getSubscription: async () => subscription, subscribe } }),
    },
  });
}

async function mount() {
  const view = render(<ReminderSync />);
  await act(async () => {});
  await act(async () => {});
  return view;
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(Response.json({ on: true }));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const SUBSCRIPTION = { endpoint: "https://web.push.apple.com/abc" };

describe("ReminderSync", () => {
  it("tells the server, once, that this device is still here", async () => {
    browser({ permission: "granted", subscription: SUBSCRIPTION });
    const view = await mount();
    view.rerender(<ReminderSync />);
    await act(async () => {});
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/reminders/device");
    expect(JSON.parse(init.body)).toEqual({ endpoint: SUBSCRIPTION.endpoint, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone });
    expect(view.container).toBeEmptyDOMElement();
  });

  it.each([
    ["permission was never given", { permission: "default", subscription: SUBSCRIPTION }],
    ["notifications are blocked", { permission: "denied", subscription: SUBSCRIPTION }],
    ["reminders are off on this device", { permission: "granted", subscription: null }],
  ])("does nothing when %s, and never asks", async (_, state) => {
    browser(state);
    await mount();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(requestPermission).not.toHaveBeenCalled();
    expect(register).not.toHaveBeenCalled();
    expect(subscribe).not.toHaveBeenCalled();
  });

  it("does nothing in a browser without push, and hides a failed request", async () => {
    vi.stubGlobal("navigator", {});
    await mount();
    expect(fetchMock).not.toHaveBeenCalled();
    browser({ permission: "granted", subscription: SUBSCRIPTION });
    fetchMock.mockRejectedValue(new Error("network"));
    await mount();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
