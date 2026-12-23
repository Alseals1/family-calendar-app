// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc }) }));

import { REMINDER_COPY } from "@/lib/copy";
import { turnOffReminders, turnOnReminders } from "./actions";

const VALID = { endpoint: "https://web.push.apple.com/abc", timeZone: "America/New_York" };
const FAILED = { ok: false, formError: REMINDER_COPY.deviceFailed };

beforeEach(() => {
  rpc.mockReset();
  rpc.mockResolvedValue({ data: null, error: null });
});

describe("turnOnReminders", () => {
  it("registers this device for the caller", async () => {
    expect(await turnOnReminders(VALID)).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("register_push_device", { p_endpoint: VALID.endpoint, p_time_zone: VALID.timeZone });
  });

  it("refuses an address that is not a push service, without a call", async () => {
    for (const input of [null, {}, { ...VALID, endpoint: "https://example.test/x" }, { ...VALID, timeZone: "" }]) {
      expect(await turnOnReminders(input)).toEqual(FAILED);
    }
    expect(rpc).not.toHaveBeenCalled();
  });

  it("shows our own text for a database error", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "no_family" } });
    expect(await turnOnReminders(VALID)).toEqual(FAILED);
  });
});

describe("turnOffReminders", () => {
  it("removes this device", async () => {
    expect(await turnOffReminders(VALID.endpoint)).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("remove_push_device", { p_endpoint: VALID.endpoint });
  });

  it("fails with our own text", async () => {
    expect(await turnOffReminders(5)).toEqual(FAILED);
    rpc.mockResolvedValue({ data: null, error: { message: "x" } });
    expect(await turnOffReminders(VALID.endpoint)).toEqual(FAILED);
  });
});
