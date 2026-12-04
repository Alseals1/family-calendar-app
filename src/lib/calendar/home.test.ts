import { describe, expect, it } from "vitest";
import { toAllDayRange } from "@/lib/dates/all-day";
import { localDateTimeToUtc } from "@/lib/dates/zoned";
import { makeEvent } from "@/lib/events/fixtures";
import type { CalendarEvent } from "@/lib/events/schema";
import { HOME_UPCOMING_DAYS, homeSchedule } from "./home";

const CHICAGO = "America/Chicago";
const TODAY = "2026-12-04";

function allDay(id: string, startDate: string, endDate: string): CalendarEvent {
  const { startTime, endTime } = toAllDayRange(startDate, endDate);
  return makeEvent({ id, is_all_day: true, start_time: startTime, end_time: endTime });
}

function timed(id: string, date: string, start: string, end: string, zone = CHICAGO): CalendarEvent {
  return makeEvent({
    id,
    start_time: localDateTimeToUtc(date, start, zone),
    end_time: localDateTimeToUtc(date, end, zone),
  });
}

const ids = (events: CalendarEvent[]) => events.map((e) => e.id);

describe("homeSchedule", () => {
  it("looks 7 days ahead", () => {
    expect(HOME_UPCOMING_DAYS).toBe(7);
  });

  it("puts today's event under today and tomorrow's under the first upcoming day", () => {
    const result = homeSchedule([timed("now", TODAY, "09:00", "10:00"), timed("next", "2026-12-05", "09:00", "10:00")], TODAY, CHICAGO);
    expect(ids(result.today)).toEqual(["now"]);
    expect(result.upcoming.map((d) => d.date)).toEqual(["2026-12-05"]);
    expect(ids(result.upcoming[0].events)).toEqual(["next"]);
  });

  it("includes today + 7, leaves out today + 8 and yesterday, and drops empty days", () => {
    const result = homeSchedule(
      [
        timed("yesterday", "2026-12-03", "09:00", "10:00"),
        timed("d7", "2026-12-11", "09:00", "10:00"),
        timed("d8", "2026-12-12", "09:00", "10:00"),
        timed("d3", "2026-12-07", "09:00", "10:00"),
      ],
      TODAY,
      CHICAGO,
    );
    expect(result.today).toEqual([]);
    expect(result.upcoming.map((d) => d.date)).toEqual(["2026-12-07", "2026-12-11"]);
  });

  it("shows a multi-day event on each day it covers", () => {
    const result = homeSchedule([allDay("trip", TODAY, "2026-12-05")], TODAY, CHICAGO);
    expect(ids(result.today)).toEqual(["trip"]);
    expect(result.upcoming.map((d) => d.date)).toEqual(["2026-12-05"]);
    expect(ids(result.upcoming[0].events)).toEqual(["trip"]);
  });

  it("keeps an event that already ended today", () => {
    expect(ids(homeSchedule([timed("early", TODAY, "00:30", "01:00")], TODAY, CHICAGO).today)).toEqual(["early"]);
  });

  it("orders today's events: all-day first, then by start time", () => {
    const result = homeSchedule(
      [timed("late", TODAY, "15:00", "16:00"), timed("early", TODAY, "08:00", "09:00"), allDay("holiday", TODAY, TODAY)],
      TODAY,
      CHICAGO,
    );
    expect(ids(result.today)).toEqual(["holiday", "early", "late"]);
  });

  it("places a 23:30 local event under today even though it is already tomorrow in UTC", () => {
    const event = timed("night", TODAY, "23:30", "23:45");
    expect(event.start_time.startsWith("2026-12-05T05:30")).toBe(true);
    const result = homeSchedule([event], TODAY, CHICAGO);
    expect(ids(result.today)).toEqual(["night"]);
    expect(result.upcoming).toEqual([]);
  });

  it("places an all-day event on today under today, never shifted a day", () => {
    for (const zone of [CHICAGO, "UTC", "Pacific/Auckland"]) {
      const result = homeSchedule([allDay("day", TODAY, TODAY)], TODAY, zone);
      expect(ids(result.today)).toEqual(["day"]);
      expect(result.upcoming).toEqual([]);
    }
  });

  it("works in UTC", () => {
    const result = homeSchedule([timed("a", TODAY, "23:30", "23:45", "UTC"), timed("b", "2026-12-05", "00:30", "01:00", "UTC")], TODAY, "UTC");
    expect(ids(result.today)).toEqual(["a"]);
    expect(ids(result.upcoming[0].events)).toEqual(["b"]);
  });

  it("returns nothing for no events", () => {
    expect(homeSchedule([], TODAY, CHICAGO)).toEqual({ today: [], upcoming: [] });
  });
});
