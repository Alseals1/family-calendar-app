import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import type { Database } from "@/types/database";
import { DEFAULT_REMINDER_SETTINGS, getMyReminderSettings } from "./queries";

function client(result: { data: unknown; error: unknown }) {
  const maybeSingle = vi.fn(async () => result);
  const select = vi.fn(() => ({ maybeSingle }));
  const from = vi.fn(() => ({ select }));
  return { supabase: { from } as unknown as SupabaseClient<Database>, from };
}

describe("getMyReminderSettings", () => {
  it("maps the caller's own row", async () => {
    const { supabase, from } = client({
      data: { mode: "digest", lead_minutes: 60, morning_hour: 8, time_zone: "Europe/Berlin" },
      error: null,
    });
    expect(await getMyReminderSettings(supabase)).toEqual({
      mode: "digest",
      leadMinutes: 60,
      morningHour: 8,
      timeZone: "Europe/Berlin",
    });
    expect(from).toHaveBeenCalledWith("reminder_settings");
  });

  it("is Off, 30 minutes and 7 AM when there is no row, an error or an unknown value", async () => {
    expect(DEFAULT_REMINDER_SETTINGS).toEqual({ mode: "off", leadMinutes: 30, morningHour: 7, timeZone: "UTC" });
    for (const result of [
      { data: null, error: null },
      { data: null, error: { message: "x" } },
      { data: { mode: "hourly", lead_minutes: 5, morning_hour: 3, time_zone: "UTC" }, error: null },
    ]) {
      expect(await getMyReminderSettings(client(result).supabase)).toEqual(DEFAULT_REMINDER_SETTINGS);
    }
  });
});
