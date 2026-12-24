import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { reminderSettingsSchema, type ReminderSettings } from "./schemas";

export const DEFAULT_REMINDER_SETTINGS: ReminderSettings = {
  mode: "off",
  leadMinutes: 30,
  morningHour: 7,
  timeZone: "UTC",
};

/**
 * The caller's own reminder settings. Row level security returns no one else's row, the other adult
 * included. No row yet, or any failure, gives the defaults, so Settings always opens.
 */
export async function getMyReminderSettings(supabase: SupabaseClient<Database>): Promise<ReminderSettings> {
  const { data, error } = await supabase
    .from("reminder_settings")
    .select("mode, lead_minutes, morning_hour, time_zone")
    .maybeSingle();
  if (error || !data) return DEFAULT_REMINDER_SETTINGS;
  const parsed = reminderSettingsSchema.safeParse({
    mode: data.mode,
    leadMinutes: data.lead_minutes,
    morningHour: data.morning_hour,
    timeZone: data.time_zone,
  });
  return parsed.success ? parsed.data : DEFAULT_REMINDER_SETTINGS;
}
