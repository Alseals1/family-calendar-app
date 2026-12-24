import { describe, expect, it } from "vitest";
import { deviceState, isIosDevice, type DeviceFacts } from "./device-support";

const facts = (over: Partial<DeviceFacts> = {}): DeviceFacts => ({
  hasPush: true,
  permission: "default",
  isIos: false,
  isStandalone: false,
  isRegistered: false,
  ...over,
});

describe("deviceState (criterion 3)", () => {
  it("is on only when the browser allows it and the server has this device", () => {
    expect(deviceState(facts({ permission: "granted", isRegistered: true }))).toBe("on");
    expect(deviceState(facts({ permission: "granted" }))).toBe("off");
    expect(deviceState(facts())).toBe("off");
    expect(deviceState(facts({ isRegistered: true }))).toBe("off");
  });

  it("is blocked when notifications are denied, whatever the server says", () => {
    expect(deviceState(facts({ permission: "denied" }))).toBe("blocked");
    expect(deviceState(facts({ permission: "denied", isRegistered: true }))).toBe("blocked");
  });

  it("explains the Home Screen on an iPhone in Safari, and nowhere else", () => {
    expect(deviceState(facts({ hasPush: false, permission: null, isIos: true }))).toBe("install");
    expect(deviceState(facts({ hasPush: false, permission: null, isIos: true, isStandalone: true }))).toBe("unsupported");
    expect(deviceState(facts({ hasPush: false, permission: null }))).toBe("unsupported");
    expect(deviceState(facts({ isIos: true, isStandalone: true }))).toBe("off");
  });
});

describe("isIosDevice", () => {
  it("knows iPhones, and iPads that say they are a Mac", () => {
    expect(isIosDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", 5)).toBe(true);
    expect(isIosDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 5)).toBe(true);
    expect(isIosDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)", 0)).toBe(false);
    expect(isIosDevice("Mozilla/5.0 (Linux; Android 15)", 5)).toBe(false);
  });
});
