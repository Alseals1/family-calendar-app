import type { z } from "zod";
import { fieldErrors } from "@/lib/auth/schemas";
import { EVENT_COPY } from "@/lib/copy";
import { fromAllDayRange, toAllDayRange, type DateKey } from "@/lib/dates/all-day";
import { defaultEventTimes } from "@/lib/dates/rounding";
import { localDateTimeToUtc, utcToLocalDateTime } from "@/lib/dates/zoned";
import { defaultVisibility, type CalendarScope } from "./defaults";
import type { EventField } from "./form-state";
import { eventInputSchema, type CalendarEvent, type RepeatChoice, type Visibility } from "./schema";

/** What the event form edits. Dates are `yyyy-MM-dd` and times `HH:mm`, in the viewer's zone. */
export type EventFormValues = {
  title: string;
  description: string;
  location: string;
  isAllDay: boolean;
  startDate: string;
  startTime: string;
  endDate: string;
  endTime: string;
  visibility: Visibility;
  assignedMemberIds: string[];
  /** T21: "none", "weekly" or "monthly"; the weekday and day come from the start date. */
  repeatRule: RepeatChoice;
  /** The inclusive end date, `yyyy-MM-dd`, or "" for none. */
  repeatUntil: string;
};

export type EventFormErrors = Partial<Record<EventField, string>>;

/** The event as the action takes it: UTC instants, before the schema trims and defaults it. */
export type EventInputPayload = z.input<typeof eventInputSchema>;

export type ToEventInputResult =
  | { ok: true; input: EventInputPayload }
  | { ok: false; fieldErrors: EventFormErrors };

const DAY_MS = 86_400_000;

function dayNumber(date: DateKey): number {
  return Date.parse(`${date}T00:00:00Z`) / DAY_MS;
}

function addDays(date: DateKey, days: number): DateKey {
  return new Date((dayNumber(date) + days) * DAY_MS).toISOString().slice(0, 10);
}

function defaultTimes(now: Date, timeZone: string) {
  const { start, end } = defaultEventTimes(now, timeZone);
  return {
    start: utcToLocalDateTime(start.toISOString(), timeZone),
    end: utcToLocalDateTime(end.toISOString(), timeZone),
  };
}

/**
 * The values a new event opens with (EVT-7, D-09): now rounded up to :00/:30 in `timeZone`, one hour
 * long, Private (or Family from the family scope), nothing assigned. `date` puts the start on that day
 * and keeps the same length (used when a calendar day is tapped).
 */
export function newEventFormValues({
  now,
  timeZone,
  scope,
  date,
}: {
  now: Date;
  timeZone: string;
  scope: CalendarScope;
  date?: DateKey;
}): EventFormValues {
  const { start, end } = defaultTimes(now, timeZone);
  const spanDays = dayNumber(end.date) - dayNumber(start.date);
  const startDate = date ?? start.date;
  return {
    title: "",
    description: "",
    location: "",
    isAllDay: false,
    startDate,
    startTime: start.time,
    endDate: addDays(startDate, spanDays),
    endTime: end.time,
    visibility: defaultVisibility(scope),
    assignedMemberIds: [],
    repeatRule: "none",
    repeatUntil: "",
  };
}

/**
 * The prefill for editing. An all-day event keeps its stored dates (never zone-shifted, D-08); its
 * time fields take the new-event defaults so un-ticking All day leaves sensible times.
 */
export function eventFormValuesFrom(event: CalendarEvent, timeZone: string, now: Date): EventFormValues {
  const when = event.is_all_day ? allDayWhen(event, timeZone, now) : timedWhen(event, timeZone);
  return {
    title: event.title,
    description: event.description ?? "",
    location: event.location ?? "",
    isAllDay: event.is_all_day,
    ...when,
    visibility: event.visibility,
    assignedMemberIds: event.assignedMemberIds,
    repeatRule: event.repeat?.rule ?? "none",
    repeatUntil: event.repeat?.until ?? "",
  };
}

type When = Pick<EventFormValues, "startDate" | "startTime" | "endDate" | "endTime">;

function timedWhen(event: CalendarEvent, timeZone: string): When {
  const start = utcToLocalDateTime(event.start_time, timeZone);
  const end = utcToLocalDateTime(event.end_time, timeZone);
  return { startDate: start.date, startTime: start.time, endDate: end.date, endTime: end.time };
}

function allDayWhen(event: CalendarEvent, timeZone: string, now: Date): When {
  const { start, end } = defaultTimes(now, timeZone);
  return { ...fromAllDayRange(event.start_time, event.end_time), startTime: start.time, endTime: end.time };
}

const MINUTE_MS = 60_000;

/** Wall-clock minutes for a local date and time, or NaN when either is unreadable. */
function wallMinutes(date: string, time: string): number {
  return Date.parse(`${date}T${time}:00Z`) / MINUTE_MS;
}

function fromWallMinutes(minutes: number): { date: DateKey; time: string } {
  const iso = new Date(minutes * MINUTE_MS).toISOString();
  return { date: iso.slice(0, 10), time: iso.slice(11, 16) };
}

/**
 * Change the start date or time and move the end by the same amount, so the event keeps its length
 * (the one-hour default of EVT-7 survives a new start). An all-day event moves its end date by the
 * same number of days. If the old or new start cannot be read (a half-typed date), the end stays put.
 */
export function moveStart(
  values: EventFormValues,
  change: Partial<Pick<EventFormValues, "startDate" | "startTime">>,
): EventFormValues {
  const next = { ...values, ...change };
  if (values.isAllDay) {
    const days = dayNumber(next.startDate) - dayNumber(values.startDate);
    if (!Number.isFinite(days) || !Number.isFinite(dayNumber(values.endDate))) return next;
    return { ...next, endDate: addDays(values.endDate, days) };
  }
  const shift = wallMinutes(next.startDate, next.startTime) - wallMinutes(values.startDate, values.startTime);
  const end = wallMinutes(values.endDate, values.endTime);
  if (!Number.isFinite(shift) || !Number.isFinite(end)) return next;
  const moved = fromWallMinutes(end + shift);
  return { ...next, endDate: moved.date, endTime: moved.time };
}

/**
 * The date that names the Repeat choices ("Weekly on Tuesday"). For an occurrence of a series it is
 * the occurrence's date under the rule until the person changes the start date, so a one-off moved
 * to Wednesday still reads as the Tuesday series it belongs to; the database keeps the series' day
 * unless the date is changed (review F2). Otherwise it is the start date.
 */
export function repeatRuleDate(values: EventFormValues, initial: EventFormValues, occurrenceDate?: DateKey): string {
  return occurrenceDate && values.startDate === initial.startDate ? occurrenceDate : values.startDate;
}

/** A conversion that fails becomes an empty string, which the schema reports as `timeInvalid`. */
function attempt(convert: () => string): string {
  try {
    return convert();
  } catch {
    return "";
  }
}

/**
 * Local date and time to the UTC payload the action takes, checked with the shared schema (the
 * action checks again; the database is the third line). All-day events use `toAllDayRange`.
 */
export function toEventInput(values: EventFormValues, timeZone: string): ToEventInputResult {
  const startTime = attempt(() =>
    values.isAllDay
      ? toAllDayRange(values.startDate, values.startDate).startTime
      : localDateTimeToUtc(values.startDate, values.startTime, timeZone),
  );
  const endTime = attempt(() =>
    values.isAllDay
      ? toAllDayRange(values.endDate, values.endDate).endTime
      : localDateTimeToUtc(values.endDate, values.endTime, timeZone),
  );
  const input: EventInputPayload = {
    title: values.title,
    description: values.description,
    location: values.location,
    isAllDay: values.isAllDay,
    startTime,
    endTime,
    visibility: values.visibility,
    assignedMemberIds: values.assignedMemberIds,
    repeatRule: values.repeatRule,
    repeatUntil: values.repeatUntil || null,
    // A series keeps its wall-clock time in the zone it was saved in (spec criterion 4).
    timeZone,
  };
  const parsed = eventInputSchema.safeParse(input);
  if (parsed.success) return { ok: true, input };
  const errors = fieldErrors(parsed);
  // An unreadable time reads the same whatever the schema's wording.
  if (!startTime) errors.startTime = EVENT_COPY.timeInvalid;
  if (!endTime) errors.endTime = EVENT_COPY.timeInvalid;
  return { ok: false, fieldErrors: errors };
}
