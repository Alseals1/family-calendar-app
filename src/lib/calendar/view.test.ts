import { describe, expect, it } from "vitest";
import { CALENDAR_COPY } from "@/lib/copy";
import { CALENDAR_VIEWS, parseView, resolveView, switchTargets, toolbarNav, VIEW_COOKIE, viewCookie } from "./view";

describe("parseView", () => {
  it("accepts the three views", () => {
    expect(CALENDAR_VIEWS).toEqual(["month", "week", "agenda"]);
    expect(parseView("month")).toBe("month");
    expect(parseView("week")).toBe("week");
    expect(parseView("agenda")).toBe("agenda");
  });

  it("ignores anything else", () => {
    expect(parseView("day")).toBeNull();
    expect(parseView("")).toBeNull();
    expect(parseView("WEEK")).toBeNull();
    expect(parseView(["week", "month"])).toBeNull();
    expect(parseView(undefined)).toBeNull();
  });
});

describe("resolveView", () => {
  it("prefers a valid ?view=", () => {
    expect(resolveView({ view: "week", month: "2026-12", cookie: "agenda" })).toBe("week");
  });

  it("uses month when ?month= is present and ?view= is missing or invalid", () => {
    expect(resolveView({ view: undefined, month: "2026-12", cookie: "agenda" })).toBe("month");
    expect(resolveView({ view: "day", month: "2026-12", cookie: "agenda" })).toBe("month");
  });

  it("uses a valid cookie next", () => {
    expect(resolveView({ view: undefined, month: null, cookie: "agenda" })).toBe("agenda");
    expect(resolveView({ view: "nope", month: null, cookie: "week" })).toBe("week");
  });

  it("uses the profile default after the cookie (D-16)", () => {
    expect(resolveView({ view: undefined, month: null, cookie: undefined, defaultView: "agenda" })).toBe("agenda");
    expect(resolveView({ view: undefined, month: null, cookie: "junk", defaultView: "week" })).toBe("week");
    expect(resolveView({ view: undefined, month: null, cookie: "week", defaultView: "agenda" })).toBe("week");
  });

  it("puts ?view= first and ?month= before the cookie and the profile default", () => {
    expect(resolveView({ view: "agenda", month: null, cookie: "week", defaultView: "week" })).toBe("agenda");
    expect(resolveView({ view: undefined, month: "2026-12", cookie: "agenda", defaultView: "agenda" })).toBe("month");
  });

  it("ignores an unknown profile default", () => {
    expect(resolveView({ view: undefined, month: null, cookie: undefined, defaultView: "day" })).toBe("month");
    expect(resolveView({ view: undefined, month: null, cookie: undefined, defaultView: null })).toBe("month");
  });

  it("falls back to month", () => {
    expect(resolveView({ view: undefined, month: null, cookie: undefined })).toBe("month");
    expect(resolveView({ view: undefined, month: null, cookie: "junk" })).toBe("month");
  });
});

describe("viewCookie", () => {
  it("writes the view for /calendar for a year", () => {
    expect(VIEW_COOKIE).toBe("fc_calendar_view");
    expect(viewCookie("agenda", false)).toBe("fc_calendar_view=agenda; Path=/calendar; Max-Age=31536000; SameSite=Lax");
  });

  it("adds Secure on https", () => {
    expect(viewCookie("week", true)).toBe(
      "fc_calendar_view=week; Path=/calendar; Max-Age=31536000; SameSite=Lax; Secure",
    );
  });
});

describe("switchTargets", () => {
  const base = { today: "2026-12-03", selected: null, anchor: "2026-12-03", month: "2026-12" };

  it("from month goes to the selected date when it is in the shown month", () => {
    const targets = switchTargets({ ...base, view: "month", selected: "2026-12-17" });
    expect(targets.week).toBe("/calendar?view=week&date=2026-12-17");
    expect(targets.agenda).toBe("/calendar?view=agenda&date=2026-12-17");
    expect(targets.month).toBe("/calendar?view=month&month=2026-12");
  });

  it("from month goes to today when the selection is elsewhere and today is in the month", () => {
    const targets = switchTargets({ ...base, view: "month", selected: "2026-11-30" });
    expect(targets.week).toBe("/calendar?view=week&date=2026-12-03");
  });

  it("from a month that is not the current one goes to the 1st", () => {
    const targets = switchTargets({ ...base, view: "month", month: "2027-02" });
    expect(targets.week).toBe("/calendar?view=week&date=2027-02-01");
    expect(targets.agenda).toBe("/calendar?view=agenda&date=2027-02-01");
    expect(targets.month).toBe("/calendar?view=month&month=2027-02");
  });

  it("from week or agenda goes to the month of the anchor", () => {
    expect(switchTargets({ ...base, view: "week", anchor: "2027-01-02" }).month).toBe("/calendar?view=month&month=2027-01");
    expect(switchTargets({ ...base, view: "agenda", anchor: "2026-11-30" }).month).toBe("/calendar?view=month&month=2026-11");
  });

  it("switches between week and agenda keeping the anchor", () => {
    const fromWeek = switchTargets({ ...base, view: "week", anchor: "2026-12-20" });
    expect(fromWeek.agenda).toBe("/calendar?view=agenda&date=2026-12-20");
    const fromAgenda = switchTargets({ ...base, view: "agenda", anchor: "2026-12-20" });
    expect(fromAgenda.week).toBe("/calendar?view=week&date=2026-12-20");
  });
});

describe("toolbarNav", () => {
  it("month: the month name, month links, and Today with the view", () => {
    const nav = toolbarNav({ view: "month", month: "2026-12", anchor: "2026-12-01", weekStartsOn: 0 });
    expect(nav.title).toBe("December 2026");
    expect(nav.previous).toEqual({ href: "/calendar?month=2026-11", label: CALENDAR_COPY.previousMonth });
    expect(nav.next).toEqual({ href: "/calendar?month=2027-01", label: CALENDAR_COPY.nextMonth });
    expect(nav.todayHref).toBe("/calendar?view=month");
  });

  it("week: the week range and links 7 days apart", () => {
    const nav = toolbarNav({ view: "week", month: "2026-12", anchor: "2026-12-03", weekStartsOn: 0 });
    expect(nav.title).toBe("Nov 29 – Dec 5, 2026");
    expect(nav.previous).toEqual({ href: "/calendar?view=week&date=2026-11-26", label: CALENDAR_COPY.previousWeek });
    expect(nav.next).toEqual({ href: "/calendar?view=week&date=2026-12-10", label: CALENDAR_COPY.nextWeek });
    expect(nav.todayHref).toBe("/calendar?view=week");
  });

  it("week: wraps the year", () => {
    const nav = toolbarNav({ view: "week", month: "2026-12", anchor: "2026-12-31", weekStartsOn: 0 });
    expect(nav.title).toBe("Dec 27, 2026 – Jan 2, 2027");
    expect(nav.next.href).toBe("/calendar?view=week&date=2027-01-07");
  });

  it("week: honors a Monday start", () => {
    const nav = toolbarNav({ view: "week", month: "2026-12", anchor: "2026-12-03", weekStartsOn: 1 });
    expect(nav.title).toBe("Nov 30 – Dec 6, 2026");
  });

  it("agenda: the 30-day range and links 30 days apart", () => {
    const nav = toolbarNav({ view: "agenda", month: "2026-12", anchor: "2026-12-03", weekStartsOn: 0 });
    expect(nav.title).toBe("Dec 3, 2026 – Jan 1, 2027");
    expect(nav.previous).toEqual({ href: "/calendar?view=agenda&date=2026-11-03", label: CALENDAR_COPY.previous30Days });
    expect(nav.next).toEqual({ href: "/calendar?view=agenda&date=2027-01-02", label: CALENDAR_COPY.next30Days });
    expect(nav.todayHref).toBe("/calendar?view=agenda");
  });
});
