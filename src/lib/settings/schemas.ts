import { z } from "zod";
import { CALENDAR_VIEWS } from "@/lib/calendar/view";
import { SETTINGS_COPY } from "@/lib/copy";
import type { WeekStartsOn } from "@/lib/dates/ranges";

/**
 * Calendar preferences. The form sends the week start as the strings "0" and "1"; the action
 * passes numbers. Either way the parsed value is the number the database stores.
 */
export const preferencesSchema = z.object({
  weekStartsOn: z
    .union([z.enum(["0", "1"]), z.literal(0), z.literal(1)], { error: SETTINGS_COPY.weekStartsOnInvalid })
    .transform((value): WeekStartsOn => (Number(value) === 1 ? 1 : 0)),
  defaultView: z.enum(CALENDAR_VIEWS, { error: SETTINGS_COPY.defaultViewInvalid }),
});

export type PreferencesInput = z.input<typeof preferencesSchema>;
export type Preferences = z.output<typeof preferencesSchema>;
