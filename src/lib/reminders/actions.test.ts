// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpc, upsert, getUser, revalidatePath } = vi.hoisted(() => ({
  rpc: vi.fn(),
  upsert: vi.fn(),
  getUser: vi.fn(),
  revalidatePath: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ rpc, auth: { getUser }, from: (table: string) => ({ upsert: (row: unknown) => upsert(table, row) }) }),
}));

import { REMINDER_COPY } from "@/lib/copy";
import { saveReminderSettings, turnOffReminders, turnOnReminders } from "./actions";

const VALID = { endpoint: "https://web.push.apple.com/abc", timeZone: "America/New_York" };
const FAILED = { ok: false, formError: REMINDER_COPY.deviceFailed };

beforeEach(() => {
  rpc.mockReset();
  rpc.mockResolvedValue({ data: null, error: null });
  upsert.mockReset();
  upsert.mockResolvedValue({ error: null });
  getUser.mockResolvedValue({ data: { user: { id: "user-me" } } });
});

describe("saveReminderSettings", () => {
  const settings = { mode: "digest", leadMinutes: 30, morningHour: 8, timeZone: "America/New_York" };

  it("saves the caller's own row, whoever the input names", async () => {
    expect(await saveReminderSettings({ ...settings, userId: "user-spouse", user_id: "user-spouse" })).toEqual({ ok: true });
    expect(upsert).toHaveBeenCalledWith("reminder_settings", {
      user_id: "user-me",
      mode: "digest",
      lead_minutes: 30,
      morning_hour: 8,
      time_zone: "America/New_York",
    });
    expect(revalidatePath).toHaveBeenCalledWith("/settings");
  });

  it("returns the field errors of a bad value, without a write", async () => {
    expect(await saveReminderSettings({ ...settings, leadMinutes: 5 })).toEqual({
      ok: false,
      fieldErrors: { leadMinutes: REMINDER_COPY.leadInvalid },
    });
    expect(upsert).not.toHaveBeenCalled();
  });

  it("shows our own text when it cannot save", async () => {
    upsert.mockResolvedValue({ error: { message: "x" } });
    expect(await saveReminderSettings(settings)).toEqual({ ok: false, formError: REMINDER_COPY.saveFailed });
    getUser.mockResolvedValue({ data: { user: null } });
    expect(await saveReminderSettings(settings)).toEqual({ ok: false, formError: REMINDER_COPY.saveFailed });
  });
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
