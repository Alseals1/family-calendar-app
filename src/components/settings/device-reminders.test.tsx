import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { REMINDER_COPY } from "@/lib/copy";
import { turnOffReminders, turnOnReminders } from "@/lib/reminders/actions";
import { DeviceReminders } from "./device-reminders";

vi.mock("@/lib/reminders/actions", () => ({ turnOnReminders: vi.fn(), turnOffReminders: vi.fn() }));

const DEVICE = REMINDER_COPY.device;
const ENDPOINT = "https://web.push.apple.com/new";
const PUBLIC_KEY = "BAAA";
const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

type Sub = { endpoint: string; unsubscribe: ReturnType<typeof vi.fn> };
let current: Sub | null;
let order: string[];

function makeSub(endpoint: string): Sub {
  return {
    endpoint,
    unsubscribe: vi.fn(async () => {
      order.push(`unsubscribe ${endpoint}`);
      current = null;
      return true;
    }),
  };
}

function browser({
  permission = "default",
  answer = "granted",
  subscription = null as Sub | null,
  serverOn = true,
  userAgent = "Mozilla/5.0 (Linux; Android 15)",
  push = true,
} = {}) {
  current = subscription;
  order = [];
  const pushManager = {
    getSubscription: async () => current,
    subscribe: vi.fn(async (options: unknown) => {
      void options;
      order.push("subscribe");
      return (current = makeSub(ENDPOINT));
    }),
  };
  const registration = { pushManager };
  const register = vi.fn(async () => (order.push("register"), registration));
  const notification = {
    permission,
    requestPermission: vi.fn(async () => {
      order.push("ask");
      return (notification.permission = answer);
    }),
  };
  vi.stubGlobal("navigator", {
    userAgent,
    maxTouchPoints: 5,
    ...(push ? { serviceWorker: { register, ready: Promise.resolve(registration), getRegistration: async () => registration } } : {}),
  });
  if (push) {
    vi.stubGlobal("Notification", notification);
    vi.stubGlobal("PushManager", class {});
  }
  vi.stubGlobal("matchMedia", () => ({ matches: false }));
  const fetchMock = vi.fn(async () => Response.json({ on: serverOn }));
  vi.stubGlobal("fetch", fetchMock);
  return { notification, register, pushManager, fetchMock };
}

const button = (name: string) => screen.findByRole("button", { name });

beforeEach(() => {
  vi.mocked(turnOnReminders).mockReset().mockResolvedValue({ ok: true });
  vi.mocked(turnOffReminders).mockReset().mockResolvedValue({ ok: true });
});
afterEach(() => vi.unstubAllGlobals());

describe("DeviceReminders", () => {
  it("is off until the adult asks, and never asks for permission by itself", async () => {
    const { notification } = browser();
    render(<DeviceReminders publicKey={PUBLIC_KEY} />);
    expect(await screen.findByText(DEVICE.off)).toBeInTheDocument();
    expect(await button(DEVICE.turnOn)).toBeEnabled();
    expect(notification.requestPermission).not.toHaveBeenCalled();
  });

  it("turns on: asks, registers the worker, subscribes with the public key, then tells the server", async () => {
    const { register, pushManager } = browser();
    render(<DeviceReminders publicKey={PUBLIC_KEY} />);
    const control = await button(DEVICE.turnOn);
    control.focus();
    fireEvent.click(control);
    expect(await screen.findByText(DEVICE.on)).toBeInTheDocument();
    expect(order).toEqual(["ask", "register", "subscribe"]);
    expect(register).toHaveBeenCalledWith("/sw.js");
    expect(pushManager.subscribe.mock.calls[0][0]).toMatchObject({ userVisibleOnly: true });
    expect(turnOnReminders).toHaveBeenCalledWith({ endpoint: ENDPOINT, timeZone });
    // One button whose label changes, so the focus stays where it was.
    expect(await button(DEVICE.turnOff)).toHaveFocus();
  });

  it("drops an old subscription first: it may be another adult's or for an old key", async () => {
    const old = makeSub("https://web.push.apple.com/old");
    browser({ permission: "granted", subscription: old, serverOn: false });
    render(<DeviceReminders publicKey={PUBLIC_KEY} />);
    expect(await screen.findByText(DEVICE.off)).toBeInTheDocument();
    fireEvent.click(await button(DEVICE.turnOn));
    expect(await screen.findByText(DEVICE.on)).toBeInTheDocument();
    expect(order).toEqual(["ask", "register", "unsubscribe https://web.push.apple.com/old", "subscribe"]);
  });

  it("is on when the server knows this device, and turns off: the server first, then the browser", async () => {
    const sub = makeSub(ENDPOINT);
    const { fetchMock } = browser({ permission: "granted", subscription: sub });
    render(<DeviceReminders publicKey={PUBLIC_KEY} />);
    expect(await screen.findByText(DEVICE.on)).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledWith("/api/reminders/device", expect.objectContaining({ method: "POST" }));
    fireEvent.click(await button(DEVICE.turnOff));
    expect(await screen.findByText(DEVICE.off)).toBeInTheDocument();
    expect(turnOffReminders).toHaveBeenCalledWith(ENDPOINT);
    expect(sub.unsubscribe).toHaveBeenCalled();
  });

  it("says that logging out anywhere pauses every device, since log out ends every session", async () => {
    browser({ permission: "granted", subscription: makeSub(ENDPOINT) });
    render(<DeviceReminders publicKey={PUBLIC_KEY} />);
    expect(await screen.findByText(/logging out on any device pauses them on all your devices/i)).toBeInTheDocument();
  });

  it("undoes the subscription when the server refuses, and says so", async () => {
    vi.mocked(turnOnReminders).mockResolvedValue({ ok: false, formError: REMINDER_COPY.deviceFailed });
    browser();
    render(<DeviceReminders publicKey={PUBLIC_KEY} />);
    fireEvent.click(await button(DEVICE.turnOn));
    expect(await screen.findByText(REMINDER_COPY.deviceFailed)).toBeInTheDocument();
    expect(order).toEqual(["ask", "register", "subscribe", `unsubscribe ${ENDPOINT}`]);
    expect(await button(DEVICE.turnOn)).toBeEnabled();
  });

  it("stays on when turning off fails", async () => {
    vi.mocked(turnOffReminders).mockResolvedValue({ ok: false, formError: REMINDER_COPY.deviceFailed });
    const sub = makeSub(ENDPOINT);
    browser({ permission: "granted", subscription: sub });
    render(<DeviceReminders publicKey={PUBLIC_KEY} />);
    fireEvent.click(await button(DEVICE.turnOff));
    expect(await screen.findByText(REMINDER_COPY.deviceFailed)).toBeInTheDocument();
    expect(screen.getByText(DEVICE.on)).toBeInTheDocument();
    expect(sub.unsubscribe).not.toHaveBeenCalled();
  });

  it("explains blocked notifications, before and after asking, with no button", async () => {
    browser({ permission: "denied" });
    const view = render(<DeviceReminders publicKey={PUBLIC_KEY} />);
    expect(await screen.findByText(DEVICE.blocked)).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
    view.unmount();

    const { register } = browser({ answer: "denied" });
    render(<DeviceReminders publicKey={PUBLIC_KEY} />);
    fireEvent.click(await button(DEVICE.turnOn));
    expect(await screen.findByText(DEVICE.blocked)).toBeInTheDocument();
    expect(register).not.toHaveBeenCalled();
  });

  it("goes back to off when the question is closed without an answer", async () => {
    const { register } = browser({ answer: "default" });
    render(<DeviceReminders publicKey={PUBLIC_KEY} />);
    fireEvent.click(await button(DEVICE.turnOn));
    await waitFor(() => expect(order).toEqual(["ask"]));
    expect(await screen.findByText(DEVICE.off)).toBeInTheDocument();
    expect(register).not.toHaveBeenCalled();
  });

  it("explains the Home Screen step on an iPhone, and says when a browser cannot do it", async () => {
    browser({ push: false, userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)" });
    const view = render(<DeviceReminders publicKey={PUBLIC_KEY} />);
    expect(await screen.findByText(DEVICE.install)).toBeInTheDocument();
    view.unmount();
    browser({ push: false });
    render(<DeviceReminders publicKey={PUBLIC_KEY} />);
    expect(await screen.findByText(DEVICE.unsupported)).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("announces changes politely", async () => {
    browser();
    render(<DeviceReminders publicKey={PUBLIC_KEY} />);
    expect((await screen.findByText(DEVICE.off)).closest("[aria-live=polite]")).not.toBeNull();
  });
});
