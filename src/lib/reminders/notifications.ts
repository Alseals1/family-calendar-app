import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { HOME_SCREEN_PATH } from "@/lib/auth/redirects";
import { dayHref } from "@/lib/calendar/view";
import { addDays } from "@/lib/calendar/week";
import { REMINDER_COPY } from "@/lib/copy";
import { fromAllDayRange, type DateKey } from "@/lib/dates/all-day";
import { localDateTimeToUtc, utcToLocalDateTime } from "@/lib/dates/zoned";
import type { CalendarEvent } from "@/lib/events/schema";
import type { FilterMember } from "@/lib/events/scope-filter";
import { alertsAdult } from "./alerts-adult";

/** One row of take_my_reminders: which event or day, never any text. */
export type ReminderAlert = {
  kind: "event" | "digest";
  rootEventId: string | null;
  occurrenceDate: DateKey | null;
  localDate: DateKey | null;
  dueAt: string;
};

/** What the service worker shows. A second notification with the same `tag` replaces the first. */
export type ReminderNotification = { title: string; body?: string; tag: string; url: string };

const DIGEST_LINES = 5;
const FEED_FRESH_MS = 7 * 86_400_000;

type Input = {
  alerts: ReminderAlert[];
  /** Events around the alerts, already limited by row level security to what this adult may see. */
  events: CalendarEvent[];
  members: FilterMember[];
  /** The signed-in adult's user id. */
  me: string;
  /** When each subscribed calendar was last refreshed, by feed id. */
  feedRefreshedAt: Map<string, string | null>;
  /** The device's zone. */
  timeZone: string;
  now: Date;
};

/** The notifications for this device's alerts (criterion 15). An alert with nothing to show is skipped. */
export function buildNotifications(input: Input): ReminderNotification[] {
  return input.alerts.flatMap((alert) => (alert.kind === "digest" ? digest(alert, input) : single(alert, input)) ?? []);
}

function single(alert: ReminderAlert, { events, timeZone, now }: Input): ReminderNotification | null {
  const event = events.find(
    (e) => (e.seriesId ?? e.id) === alert.rootEventId && e.occurrenceDate === alert.occurrenceDate && !e.isCancelled,
  );
  if (!event) return null;
  const today = utcToLocalDateTime(now.toISOString(), timeZone).date;
  return {
    title: line(event, timeZone, today),
    tag: `${alert.rootEventId}:${alert.occurrenceDate ?? "single"}`,
    url: dayHref("agenda", startDay(event, timeZone)),
  };
}

function digest(alert: ReminderAlert, input: Input): ReminderNotification | null {
  const { localDate, dueAt } = alert;
  if (!localDate) return null;
  const { members, me, timeZone } = input;
  const myMemberId = members.find((m) => m.user_id === me)?.id;
  if (!myMemberId) return null;

  const from = Date.parse(dueAt);
  const to = Date.parse(localDateTimeToUtc(addDays(localDate, 1), "00:00", timeZone));
  const today = input.events
    .filter((e) => !e.isCancelled && isFresh(e, input) && alertsAdult(e, members, myMemberId))
    .filter((e) => {
      if (!e.is_all_day) return Date.parse(e.start_time) < to && Date.parse(e.end_time) > from;
      const { startDate, endDate } = fromAllDayRange(e.start_time, e.end_time);
      return startDate <= localDate && localDate <= endDate;
    })
    .sort((a, b) => Number(b.is_all_day) - Number(a.is_all_day) || Date.parse(a.start_time) - Date.parse(b.start_time));
  if (today.length === 0) return null;

  const lines = today.slice(0, DIGEST_LINES).map((e) => line(e, timeZone, localDate));
  if (today.length > DIGEST_LINES) lines.push(REMINDER_COPY.digestMore(today.length - DIGEST_LINES));
  return {
    title: REMINDER_COPY.digestTitle(today.length),
    body: lines.join("\n"),
    tag: `digest:${localDate}`,
    url: HOME_SCREEN_PATH,
  };
}

/** Imported events count only while their calendar is at most 7 days old (D-42). */
function isFresh(event: CalendarEvent, { feedRefreshedAt, now }: Input): boolean {
  if (!event.feedId) return true;
  const refreshed = feedRefreshedAt.get(event.feedId);
  return !!refreshed && Date.parse(refreshed) >= now.getTime() - FEED_FRESH_MS;
}

function startDay(event: CalendarEvent, timeZone: string): DateKey {
  return event.is_all_day
    ? fromAllDayRange(event.start_time, event.end_time).startDate
    : utcToLocalDateTime(event.start_time, timeZone).date;
}

/** "Soccer practice, 4:00 PM". A private event's title never reaches a lock screen (D-39). */
function line(event: CalendarEvent, timeZone: string, today: DateKey): string {
  const title = event.visibility === "private" ? REMINDER_COPY.privateEvent : event.title;
  if (event.is_all_day) return REMINDER_COPY.eventLine(title, REMINDER_COPY.allDay);
  const start = new TZDate(Date.parse(event.start_time), timeZone);
  return REMINDER_COPY.eventLine(title, format(start, startDay(event, timeZone) === today ? "h:mm a" : "EEE h:mm a"));
}
