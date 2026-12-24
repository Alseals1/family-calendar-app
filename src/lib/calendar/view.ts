import { CALENDAR_PATH } from "@/lib/auth/redirects";
import { CALENDAR_COPY } from "@/lib/copy";
import type { DateKey } from "@/lib/dates/all-day";
import { AGENDA_DAYS, type CalendarView, type WeekStartsOn } from "@/lib/dates/ranges";
import { weekRangeLabel, monthLabel } from "./labels";
import { addMonths, monthOf, type MonthKey } from "./month-grid";
import { addDays, weekDays } from "./week";

export type { CalendarView };

export const CALENDAR_VIEWS: CalendarView[] = ["month", "week", "agenda"];
/** Remembers the viewer's last view. A UI preference only: never used for access. */
export const VIEW_COOKIE = "fc_calendar_view";

const YEAR_SECONDS = 31_536_000;

/** The view a `?view=` value names, or `null` for a missing, repeated or unknown value. */
export function parseView(value: string | string[] | undefined | null): CalendarView | null {
  return typeof value === "string" ? (CALENDAR_VIEWS.find((view) => view === value) ?? null) : null;
}

/**
 * The view to show (D-16): `?view=`, else month when `?month=` is given, else the remembered
 * last view (the cookie), else the profile's default view, else month.
 */
export function resolveView({
  view,
  month,
  cookie,
  defaultView,
}: {
  view: string | string[] | undefined;
  month: MonthKey | null;
  cookie: string | undefined;
  /** `profiles.default_view`, from Settings. */
  defaultView?: string | null;
}): CalendarView {
  return parseView(view) ?? (month ? "month" : (parseView(cookie) ?? parseView(defaultView) ?? "month"));
}

/** The `document.cookie` string that remembers `view` for the calendar pages for a year. */
export function viewCookie(view: CalendarView, secure: boolean): string {
  const parts = [`${VIEW_COOKIE}=${view}`, `Path=${CALENDAR_PATH}`, `Max-Age=${YEAR_SECONDS}`, "SameSite=Lax"];
  return (secure ? [...parts, "Secure"] : parts).join("; ");
}

/** The same cookie as options for `cookies().set` on the server (Settings sets it, D-16). */
export function viewCookieOptions(secure: boolean) {
  return { path: CALENDAR_PATH, maxAge: YEAR_SECONDS, sameSite: "lax" as const, secure };
}

/** The week or agenda at a day. */
export const dayHref = (view: "week" | "agenda", date: DateKey) => `${CALENDAR_PATH}?view=${view}&date=${date}`;
const monthHref = (month: MonthKey) => `${CALENDAR_PATH}?view=month&month=${month}`;

/**
 * Where each view link goes, keeping the place. From a month: the selected day when it is in the
 * month, else today when it is, else the 1st. From a week or agenda: the same anchor, and the month
 * of the anchor.
 */
export function switchTargets({
  view,
  month,
  anchor,
  selected,
  today,
}: {
  view: CalendarView;
  /** The month shown (month view). */
  month: MonthKey;
  /** The first shown day (week and agenda). */
  anchor: DateKey;
  selected: DateKey | null;
  today: DateKey;
}): Record<CalendarView, string> {
  if (view === "month") {
    const date = selected && monthOf(selected) === month ? selected : monthOf(today) === month ? today : `${month}-01`;
    return { month: monthHref(month), week: dayHref("week", date), agenda: dayHref("agenda", date) };
  }
  return { month: monthHref(monthOf(anchor)), week: dayHref("week", anchor), agenda: dayHref("agenda", anchor) };
}

type NavLink = { href: string; label: string };
export type ToolbarNav = { title: string; previous: NavLink; next: NavLink; todayHref: string };

/** The toolbar's title, previous and next links, and Today link for a view. */
export function toolbarNav({
  view,
  month,
  anchor,
  weekStartsOn,
}: {
  view: CalendarView;
  month: MonthKey;
  anchor: DateKey;
  weekStartsOn: WeekStartsOn;
}): ToolbarNav {
  const todayHref = `${CALENDAR_PATH}?view=${view}`;
  if (view === "month") {
    return {
      title: monthLabel(month),
      previous: { href: `${CALENDAR_PATH}?month=${addMonths(month, -1)}`, label: CALENDAR_COPY.previousMonth },
      next: { href: `${CALENDAR_PATH}?month=${addMonths(month, 1)}`, label: CALENDAR_COPY.nextMonth },
      todayHref,
    };
  }
  if (view === "week") {
    const days = weekDays(anchor, weekStartsOn);
    return {
      title: weekRangeLabel(days[0], days[6]),
      previous: { href: dayHref("week", addDays(anchor, -7)), label: CALENDAR_COPY.previousWeek },
      next: { href: dayHref("week", addDays(anchor, 7)), label: CALENDAR_COPY.nextWeek },
      todayHref,
    };
  }
  return {
    title: weekRangeLabel(anchor, addDays(anchor, AGENDA_DAYS - 1)),
    previous: { href: dayHref("agenda", addDays(anchor, -AGENDA_DAYS)), label: CALENDAR_COPY.previous30Days },
    next: { href: dayHref("agenda", addDays(anchor, AGENDA_DAYS)), label: CALENDAR_COPY.next30Days },
    todayHref,
  };
}
