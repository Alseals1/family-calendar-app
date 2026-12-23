"use server";

import { REMINDER_COPY } from "@/lib/copy";
import { createClient } from "@/lib/supabase/server";
import { pushTestOriginFromEnv } from "./endpoint-policy";
import { deviceSchema } from "./schemas";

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
