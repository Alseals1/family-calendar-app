"use server";

import { revalidatePath } from "next/cache";
import { SETTINGS_PATH } from "@/lib/auth/redirects";
import { fieldErrors } from "@/lib/auth/schemas";
import { REMINDER_COPY } from "@/lib/copy";
import { createClient } from "@/lib/supabase/server";
import { pushTestOriginFromEnv } from "./endpoint-policy";
import { deviceSchema, reminderSettingsSchema, type ReminderSettings } from "./schemas";

export type ReminderSettingsResult =
  | { ok: true }
  | { ok: false; fieldErrors?: Partial<Record<keyof ReminderSettings, string>>; formError?: string };

const SAVE_FAILED: ReminderSettingsResult = { ok: false, formError: REMINDER_COPY.saveFailed };

/** Saves the caller's own choice (own-row RLS, and the checks on reminder_settings). */
export async function saveReminderSettings(input: unknown): Promise<ReminderSettingsResult> {
  const parsed = reminderSettingsSchema.safeParse(input);
  if (!parsed.success) return { ok: false, fieldErrors: fieldErrors(parsed) };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return SAVE_FAILED;
  const { mode, leadMinutes, morningHour, timeZone } = parsed.data;
  const { error } = await supabase.from("reminder_settings").upsert({
    user_id: user.id,
    mode,
    lead_minutes: leadMinutes,
    morning_hour: morningHour,
    time_zone: timeZone,
  });
  if (error) return SAVE_FAILED;
  revalidatePath(SETTINGS_PATH);
  return { ok: true };
}

export type DeviceResult = { ok: true } | { ok: false; formError: string };

const FAILED: DeviceResult = { ok: false, formError: REMINDER_COPY.deviceFailed };

/** "Turn on for this device": the browser's push address, tied to the caller and this sign-in. */
export async function turnOnReminders(input: unknown): Promise<DeviceResult> {
  const parsed = deviceSchema(pushTestOriginFromEnv()).safeParse(input);
  if (!parsed.success) return FAILED;
  const supabase = await createClient();
  const { error } = await supabase.rpc("register_push_device", {
    p_endpoint: parsed.data.endpoint,
    p_time_zone: parsed.data.timeZone,
  });
  return error ? FAILED : { ok: true };
}

/** "Turn off on this device". The RPC only ever removes the caller's own device. */
export async function turnOffReminders(endpoint: unknown): Promise<DeviceResult> {
  if (typeof endpoint !== "string" || endpoint === "") return FAILED;
  const supabase = await createClient();
  const { error } = await supabase.rpc("remove_push_device", { p_endpoint: endpoint });
  return error ? FAILED : { ok: true };
}
