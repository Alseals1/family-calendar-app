import { z } from "zod";
import { REMINDER_COPY } from "@/lib/copy";
import { isTimeZone } from "@/lib/events/schema";
import { isAllowedPushEndpoint } from "./endpoint-policy";

// The choices match the checks on public.reminder_settings.
export const REMINDER_MODES = ["off", "each", "digest"] as const;
export type ReminderMode = (typeof REMINDER_MODES)[number];
export const LEAD_MINUTES = [10, 30, 60, 1440] as const;
export type LeadMinutes = (typeof LEAD_MINUTES)[number];
export const MORNING_HOURS = [6, 7, 8, 9] as const;
export type MorningHour = (typeof MORNING_HOURS)[number];

/** One of `choices`, as a number or as the string a form sends. */
function choice<T extends number>(choices: readonly T[], error: string) {
  return z
    .union([z.number(), z.string().regex(/^\d+$/, { error })], { error })
    .transform(Number)
    .refine((value): value is T => (choices as readonly number[]).includes(value), { error });
}

/** An adult's own reminder settings (spec criterion 2). */
export const reminderSettingsSchema = z.object({
  mode: z.enum(REMINDER_MODES, { error: REMINDER_COPY.modeInvalid }),
  leadMinutes: choice(LEAD_MINUTES, REMINDER_COPY.leadInvalid),
  morningHour: choice(MORNING_HOURS, REMINDER_COPY.morningInvalid),
  timeZone: z.string({ error: REMINDER_COPY.timeZoneInvalid }).refine(isTimeZone, { error: REMINDER_COPY.timeZoneInvalid }),
});

export type ReminderSettingsInput = z.input<typeof reminderSettingsSchema>;
export type ReminderSettings = z.output<typeof reminderSettingsSchema>;

/** A device's push address. `testOrigin` is the one extra origin the tests may use. */
export function pushEndpointSchema(testOrigin: string | null) {
  return z.string().refine((value) => isAllowedPushEndpoint(value, testOrigin), { error: REMINDER_COPY.deviceFailed });
}

/** What Postgres posts to the send route: 32 random bytes as base64url (private.new_reminder_ticket). */
export const reminderTicketSchema = z.object({ ticket: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });

/** The device's own time zone, which the notification text is written in. No fallback: a wrong time is worse than the plain line. */
export const pendingRequestSchema = z.object({ timeZone: z.string().refine(isTimeZone) });

/** A device and its time zone: turning reminders on, and telling the server it is still here. */
export function deviceSchema(testOrigin: string | null) {
  return z.object({ endpoint: pushEndpointSchema(testOrigin), timeZone: z.string().refine(isTimeZone) });
}
