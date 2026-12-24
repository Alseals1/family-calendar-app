import { describe, expect, it } from "vitest";
import { makeEvent, ME, MEMBERS, SPOUSE } from "@/lib/events/fixtures";
import type { CalendarEvent } from "@/lib/events/schema";
import { buildNotifications, type ReminderAlert } from "./notifications";

const TZ = "America/New_York";
// Wednesday, June 3, 2026, 3:30 PM in New York.
const NOW = new Date("2026-06-03T19:30:00Z");

const alert = (over: Partial<ReminderAlert> = {}): ReminderAlert => ({
  kind: "event",
  rootEventId: "soccer",
  occurrenceDate: null,
  localDate: "2026-06-03",
  dueAt: "2026-06-03T19:30:00Z",
  ...over,
});
const soccer = makeEvent({
  id: "soccer",
  title: "Soccer practice",
  start_time: "2026-06-03T20:00:00Z",
  end_time: "2026-06-03T21:00:00Z",
});

function build(alerts: ReminderAlert[], events: CalendarEvent[], over: Partial<Parameters<typeof buildNotifications>[0]> = {}) {
  return buildNotifications({ alerts, events, members: MEMBERS, me: ME, feedRefreshedAt: new Map(), timeZone: TZ, now: NOW, ...over });
}

describe("an event alert (criterion 15)", () => {
  it("is the event and its time, and opens that day", () => {
    expect(build([alert()], [soccer])).toEqual([
      { title: "Soccer practice, 4:00 PM", tag: "soccer:single", url: "/calendar?view=agenda&date=2026-06-03" },
    ]);
  });

  it("names the day when it is not today", () => {
    const saturday = { ...soccer, start_time: "2026-06-06T20:00:00Z", end_time: "2026-06-06T21:00:00Z" };
    expect(build([alert()], [saturday])[0]).toMatchObject({
      title: "Soccer practice, Sat 4:00 PM",
      url: "/calendar?view=agenda&date=2026-06-06",
    });
  });

  it("says all day, by the stored date in any zone", () => {
    const trip = makeEvent({
      id: "soccer",
      title: "Field trip",
      is_all_day: true,
      start_time: "2026-06-03T00:00:00Z",
      end_time: "2026-06-04T00:00:00Z",
    });
    for (const timeZone of ["America/Los_Angeles", "Pacific/Auckland"]) {
      expect(build([alert()], [trip], { timeZone })[0]).toMatchObject({
        title: "Field trip, all day",
        url: "/calendar?view=agenda&date=2026-06-03",
      });
    }
  });

  it("hides the title of the adult's own private event", () => {
    const text = JSON.stringify(build([alert()], [{ ...soccer, title: "Secret", visibility: "private" }]));
    expect(text).toContain("Private event, 4:00 PM");
    expect(text).not.toContain("Secret");
  });

  it("uses the device's own time zone", () => {
    expect(build([alert()], [soccer], { timeZone: "America/Los_Angeles" })[0].title).toBe("Soccer practice, 1:00 PM");
  });

  it("finds the right date of a series, at its changed time", () => {
    const dates = [
      { ...soccer, id: "master", key: "soccer:2026-06-03", seriesId: "soccer", occurrenceDate: "2026-06-03" },
      { ...soccer, id: "override", key: "soccer:2026-06-10", seriesId: "soccer", occurrenceDate: "2026-06-10", start_time: "2026-06-03T22:15:00Z", end_time: "2026-06-03T23:00:00Z" },
    ];
    expect(build([alert({ occurrenceDate: "2026-06-10" })], dates)).toEqual([
      { title: "Soccer practice, 6:15 PM", tag: "soccer:2026-06-10", url: "/calendar?view=agenda&date=2026-06-03" },
    ]);
  });

  it("skips a cancelled date and an event that is gone or no longer visible", () => {
    expect(build([alert()], [{ ...soccer, isCancelled: true }])).toEqual([]);
    expect(build([alert()], [])).toEqual([]);
    expect(build([alert({ occurrenceDate: "2026-06-03" })], [soccer])).toEqual([]);
  });

  it("gives one notification per alert", () => {
    const dentist = { ...soccer, id: "dentist", key: "dentist", title: "Dentist" };
    expect(build([alert(), alert({ rootEventId: "dentist" })], [soccer, dentist]).map((n) => n.title)).toEqual([
      "Soccer practice, 4:00 PM",
      "Dentist, 4:00 PM",
    ]);
  });
});

describe("a morning digest (criteria 9 and 15)", () => {
  // 7 AM in New York.
  const now = new Date("2026-06-03T11:00:00Z");
  const digest = alert({ kind: "digest", rootEventId: null, dueAt: "2026-06-03T11:00:00Z" });
  const at = (id: string, start: string, end: string, over: Partial<CalendarEvent> = {}) =>
    makeEvent({ id, start_time: start, end_time: end, ...over });
  const lines = (events: CalendarEvent[], over = {}) => build([digest], events, { now, ...over })[0]?.body?.split("\n") ?? [];

  it("counts the day's events and lists them: all-day first, then by time", () => {
    const events = [
      at("Dinner", "2026-06-03T22:00:00Z", "2026-06-03T23:00:00Z"),
      at("Dentist", "2026-06-03T14:00:00Z", "2026-06-03T15:00:00Z"),
      at("Field day", "2026-06-03T00:00:00Z", "2026-06-04T00:00:00Z", { is_all_day: true }),
    ];
    expect(build([digest], events, { now })).toEqual([
      {
        title: "Today: 3 events",
        body: "Field day, all day\nDentist, 10:00 AM\nDinner, 6:00 PM",
        tag: "digest:2026-06-03",
        url: "/home",
      },
    ]);
    expect(build([digest], [events[0]], { now })[0].title).toBe("Today: 1 event");
  });

  it("shows at most 5 lines and counts the rest", () => {
    const seven = Array.from({ length: 7 }, (_, i) => at(`E${i}`, `2026-06-03T1${i + 2}:00:00Z`, `2026-06-03T1${i + 2}:30:00Z`));
    expect(build([digest], seven, { now })[0].title).toBe("Today: 7 events");
    expect(lines(seven)).toHaveLength(6);
    expect(lines(seven)[5]).toBe("2 more");
  });

  it("hides the title of the adult's own private event", () => {
    expect(lines([at("Secret", "2026-06-03T20:00:00Z", "2026-06-03T21:00:00Z", { visibility: "private" })])).toEqual(["Private event, 4:00 PM"]);
  });

  it("leaves out what is over, tomorrow's, cancelled, or only the other adult's", () => {
    const four: [string, string] = ["2026-06-03T20:00:00Z", "2026-06-03T21:00:00Z"];
    expect(
      build(
        [digest],
        [
          at("Over", "2026-06-03T09:00:00Z", "2026-06-03T10:00:00Z"),
          at("Tomorrow", "2026-06-04T04:00:00Z", "2026-06-04T05:00:00Z"),
          at("All day tomorrow", "2026-06-04T00:00:00Z", "2026-06-05T00:00:00Z", { is_all_day: true }),
          at("Cancelled", ...four, { isCancelled: true }),
          at("Spouse's", ...four, { created_by: SPOUSE }),
          at("For spouse", ...four, { assignedMemberIds: ["m-spouse"] }),
        ],
        { now },
      ),
    ).toEqual([]);
  });

  it("counts an event that runs past 8 PM local, which is tomorrow in UTC", () => {
    expect(lines([at("Late film", "2026-06-04T01:30:00Z", "2026-06-04T03:00:00Z")])).toEqual(["Late film, 9:30 PM"]);
  });

  it("leaves out events of a feed that is more than 7 days stale", () => {
    const imported = at("Concert", "2026-06-03T20:00:00Z", "2026-06-03T21:00:00Z", {
      visibility: "family",
      calendar_type: "family",
      feedId: "feed-1",
    });
    expect(lines([imported], { feedRefreshedAt: new Map([["feed-1", "2026-05-28T11:00:00Z"]]) })).toEqual(["Concert, 4:00 PM"]);
    expect(lines([imported], { feedRefreshedAt: new Map([["feed-1", "2026-05-26T11:00:00Z"]]) })).toEqual([]);
    expect(lines([imported], { feedRefreshedAt: new Map([["feed-1", null]]) })).toEqual([]);
  });
});
