import { describe, expect, it } from "vitest";
import { toAllDayRange } from "@/lib/dates/all-day";
import { localDateTimeToUtc } from "@/lib/dates/zoned";
import { makeEvent } from "@/lib/events/fixtures";
import { AGENDA_DAYS, agendaDays } from "./agenda";

const CHICAGO = "America/Chicago";
const TOKYO = "Asia/Tokyo";

const timed = (id: string, zone: string, date: string, start: string, end: string) =>
  makeEvent({
    id,
    start_time: localDateTimeToUtc(date, start, zone),
    end_time: localDateTimeToUtc(date, end, zone),
  });

const allDay = (id: string, startDate: string, endDate: string) => {
  const { startTime, endTime } = toAllDayRange(startDate, endDate);
  return makeEvent({ id, is_all_day: true, start_time: startTime, end_time: endTime });
};

const ids = (groups: ReturnType<typeof agendaDays>) => groups.map((g) => [g.date, g.events.map((e) => e.id)]);

describe("agendaDays", () => {
  it("covers 30 days", () => {
    expect(AGENDA_DAYS).toBe(30);
  });

  it("groups by local day in date order and leaves empty days out", () => {
    const events = [
      timed("c", CHICAGO, "2026-12-10", "09:00", "10:00"),
      timed("a", CHICAGO, "2026-12-03", "09:00", "10:00"),
      timed("b", CHICAGO, "2026-12-03", "14:00", "15:00"),
    ];
    expect(ids(agendaDays(events, "2026-12-03", CHICAGO))).toEqual([
      ["2026-12-03", ["a", "b"]],
      ["2026-12-10", ["c"]],
    ]);
  });

  it("puts all-day above timed, and timed by start", () => {
    const events = [
      timed("late", CHICAGO, "2026-12-04", "15:00", "16:00"),
      timed("early", CHICAGO, "2026-12-04", "08:00", "09:00"),
      allDay("all", "2026-12-04", "2026-12-04"),
    ];
    expect(ids(agendaDays(events, "2026-12-03", CHICAGO))).toEqual([["2026-12-04", ["all", "early", "late"]]]);
  });

  it("shows a multi-day all-day event on each day it covers, clipped to the window", () => {
    const events = [allDay("trip", "2026-12-01", "2026-12-05")];
    expect(agendaDays(events, "2026-12-03", CHICAGO).map((g) => g.date)).toEqual([
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
    ]);
    const late = [allDay("trip", "2026-12-31", "2027-01-04")];
    expect(agendaDays(late, "2026-12-03", CHICAGO).map((g) => g.date)).toEqual(["2026-12-31", "2027-01-01"]);
  });

  it("includes day 30 of the window and excludes day 31", () => {
    // Start Dec 3: the 30th day is Jan 1.
    const events = [
      timed("in", CHICAGO, "2027-01-01", "09:00", "10:00"),
      timed("out", CHICAGO, "2027-01-02", "09:00", "10:00"),
    ];
    expect(ids(agendaDays(events, "2026-12-03", CHICAGO))).toEqual([["2027-01-01", ["in"]]]);
  });

  it("excludes events before the start", () => {
    expect(agendaDays([timed("old", CHICAGO, "2026-12-02", "09:00", "10:00")], "2026-12-03", CHICAGO)).toEqual([]);
  });

  it("moves a timed event to another day in another zone, but never an all-day event", () => {
    const evening = timed("t", CHICAGO, "2026-12-03", "20:00", "21:00"); // 02:00Z Dec 4, 11:00 Dec 4 in Tokyo
    const day = allDay("d", "2026-12-03", "2026-12-03");
    expect(ids(agendaDays([evening, day], "2026-12-03", CHICAGO))).toEqual([["2026-12-03", ["d", "t"]]]);
    expect(ids(agendaDays([evening, day], "2026-12-03", TOKYO))).toEqual([
      ["2026-12-03", ["d"]],
      ["2026-12-04", ["t"]],
    ]);
  });

  it("is empty with no events", () => {
    expect(agendaDays([], "2026-12-03", CHICAGO)).toEqual([]);
  });
});
