import { z } from "zod";
import { EVENT_COPY, REPEAT_COPY } from "@/lib/copy";
import type { DateKey } from "@/lib/dates/all-day";
import { utcToLocalDateTime } from "@/lib/dates/zoned";

// Limits match the database checks: events_title_length, events_description_length,
// events_location_length, events_end_after_start, events_all_day_midnight_utc.
export const TITLE_MAX = 200;
export const DESCRIPTION_MAX = 5000;
export const LOCATION_MAX = 300;

export const VISIBILITIES = ["private", "shared", "family"] as const;
export const visibilitySchema = z.enum(VISIBILITIES, { error: EVENT_COPY.visibilityInvalid });
export type Visibility = z.infer<typeof visibilitySchema>;

export const CALENDAR_TYPES = ["personal", "family"] as const;
export type CalendarType = (typeof CALENDAR_TYPES)[number];
const calendarTypeSchema = z.enum(CALENDAR_TYPES);

/** D-07: only family events are on the family calendar. */
export function calendarTypeFor(visibility: Visibility): CalendarType {
  return visibility === "family" ? "family" : "personal";
}

function isMidnightUtc(iso: string): boolean {
  const ms = Date.parse(iso);
  return !Number.isNaN(ms) && ms % 86_400_000 === 0;
}

const instant = z.iso.datetime({ offset: true, error: EVENT_COPY.timeInvalid });

/** A real calendar date as `yyyy-MM-dd`. */
export const dateKeySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const ms = Date.parse(`${value}T00:00:00Z`);
    return !Number.isNaN(ms) && new Date(ms).toISOString().slice(0, 10) === value;
  });

// T21 (#76): weekly or monthly, one weekday or day of the month (D-24).
export const REPEAT_RULES = ["weekly", "monthly"] as const;
export type RepeatRule = (typeof REPEAT_RULES)[number];
export const REPEAT_CHOICES = ["none", ...REPEAT_RULES] as const;
export type RepeatChoice = (typeof REPEAT_CHOICES)[number];

/** Occurrences of one series never overlap (spec criterion 3; events_weekly_max_7_days, events_monthly_max_28_days). */
export const MAX_OCCURRENCE_MS: Record<RepeatRule, number> = {
  weekly: 7 * 86_400_000,
  monthly: 28 * 86_400_000,
};

/** An IANA zone the platform knows (aliases included, as Postgres accepts them). */
export function isTimeZone(value: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value });
    return true;
  } catch {
    return false;
  }
}

/** The series' anchor date for a start: its local date in the zone; the UTC date for all-day (D-08). */
export function startDateKey(startTime: string, isAllDay: boolean, timeZone: string): DateKey {
  return isAllDay ? new Date(Date.parse(startTime)).toISOString().slice(0, 10) : utcToLocalDateTime(startTime, timeZone).date;
}

/** Optional text: trimmed, and an empty value becomes null. */
function optionalText(max: number, tooLong: string) {
  return z
    .string()
    .trim()
    .max(max, tooLong)
    .nullish()
    .transform((value) => (value ? value : null));
}

export const eventInputSchema = z
  .object({
    title: z
      .string({ error: EVENT_COPY.titleRequired })
      .trim()
      .min(1, EVENT_COPY.titleRequired)
      .max(TITLE_MAX, EVENT_COPY.titleTooLong),
    description: optionalText(DESCRIPTION_MAX, EVENT_COPY.descriptionTooLong),
    location: optionalText(LOCATION_MAX, EVENT_COPY.locationTooLong),
    isAllDay: z.boolean().default(false),
    startTime: instant,
    endTime: instant,
    visibility: visibilitySchema,
    assignedMemberIds: z
      .array(z.uuid({ error: EVENT_COPY.invalidMember }), { error: EVENT_COPY.invalidMember })
      .default([])
      .transform((ids) => [...new Set(ids)]),
    repeatRule: z.enum(REPEAT_CHOICES).default("none"),
    repeatUntil: z.string().nullish().transform((value) => value || null),
    timeZone: z.string().nullish().transform((value) => value || null),
  })
  .superRefine((event, ctx) => {
    const start = Date.parse(event.startTime);
    const end = Date.parse(event.endTime);
    if (end <= start) {
      ctx.addIssue({ code: "custom", path: ["endTime"], message: EVENT_COPY.endBeforeStart });
    }
    if (event.repeatRule !== "none") {
      if (end - start > MAX_OCCURRENCE_MS[event.repeatRule]) {
        ctx.addIssue({
          code: "custom",
          path: ["endTime"],
          message: event.repeatRule === "weekly" ? REPEAT_COPY.weeklyTooLong : REPEAT_COPY.monthlyTooLong,
        });
      }
      const zoneOk = event.timeZone !== null && isTimeZone(event.timeZone);
      if (!zoneOk) {
        ctx.addIssue({ code: "custom", path: ["timeZone"], message: REPEAT_COPY.timeZoneInvalid });
      }
      if (event.repeatUntil !== null) {
        if (!dateKeySchema.safeParse(event.repeatUntil).success) {
          ctx.addIssue({ code: "custom", path: ["repeatUntil"], message: REPEAT_COPY.untilInvalid });
        } else if (zoneOk && !Number.isNaN(start)) {
          const startDate = startDateKey(event.startTime, event.isAllDay, event.timeZone as string);
          if (event.repeatUntil < startDate) {
            ctx.addIssue({ code: "custom", path: ["repeatUntil"], message: REPEAT_COPY.untilBeforeStart });
          }
        }
      }
    }
    if (event.isAllDay) {
      if (!isMidnightUtc(event.startTime)) {
        ctx.addIssue({ code: "custom", path: ["startTime"], message: EVENT_COPY.allDayInvalid });
      }
      if (!isMidnightUtc(event.endTime)) {
        ctx.addIssue({ code: "custom", path: ["endTime"], message: EVENT_COPY.allDayInvalid });
      }
    }
  })
  // A single event drops any end date or zone the form still held.
  .transform((event) => (event.repeatRule === "none" ? { ...event, repeatUntil: null, timeZone: null } : event));

export type EventInput = z.infer<typeof eventInputSchema>;

export const eventIdSchema = z.uuid();

/** Which occurrence of a series, and how far a change or delete reaches (spec "Edit" and "Delete"). */
export const OCCURRENCE_SCOPES = ["this", "following", "all"] as const;
export type OccurrenceScope = (typeof OCCURRENCE_SCOPES)[number];
export const occurrenceTargetSchema = z.object({
  /** The series master or an override row. */
  eventId: z.uuid(),
  /** The occurrence's date under the rule (local date in the series' zone; UTC for all-day). */
  occurrenceDate: dateKeySchema,
  scope: z.enum(OCCURRENCE_SCOPES),
});
export type OccurrenceTarget = z.infer<typeof occurrenceTargetSchema>;

/** A series' rule, from its master (also carried by every occurrence and override). */
export type Repeat = { rule: RepeatRule; until: DateKey | null; timeZone: string };

/** The event shape the calendar views use: a row plus the ids of the members it is assigned to. */
export type CalendarEvent = {
  id: string;
  family_id: string;
  created_by: string;
  title: string;
  description: string | null;
  location: string | null;
  start_time: string;
  end_time: string;
  is_all_day: boolean;
  visibility: Visibility;
  calendar_type: CalendarType;
  assignedMemberIds: string[];
  /** Unique per shown item: the id for a single event, `<series id>:<date>` for an occurrence. */
  key: string;
  /** The series master's id for an occurrence (generated or override); null for a single event. */
  seriesId: string | null;
  /** The occurrence's date under the rule; null for a single event or a raw master row. */
  occurrenceDate: DateKey | null;
  /** A cancelled occurrence stays on the calendar, labelled (D-20). */
  isCancelled: boolean;
  repeat: Repeat | null;
  /** T23 (#78): the subscribed calendar an imported event comes from; null for every other event. */
  feedId: string | null;
  /** The feed's name, shown as "Imported from …"; null when not imported. */
  feedName: string | null;
};

/** Narrows the database's plain-string columns. A value outside the enums throws instead of being cast. */
export function parseVisibility(value: string): Visibility {
  return visibilitySchema.parse(value);
}

export function parseCalendarType(value: string): CalendarType {
  return calendarTypeSchema.parse(value);
}

export function parseRepeatRule(value: string): RepeatRule {
  return z.enum(REPEAT_RULES).parse(value);
}
