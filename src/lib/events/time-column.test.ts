import { describe, expect, it } from "vitest";
import { toAllDayRange } from "@/lib/dates/all-day";
import { localDateTimeToUtc } from "@/lib/dates/zoned";
import { makeEvent } from "./fixtures";
import { formatDuration, timeColumn } from "./time-column";

const CHICAGO = "America/Chicago";

function span(startDate: string, start: string, endDate: string, end: string) {
  return makeEvent({
    id: "e",
    start_time: localDateTimeToUtc(startDate, start, CHICAGO),
    end_time: localDateTimeToUtc(endDate, end, CHICAGO),
  });
}

describe("formatDuration", () => {
  it.each([
    [45, "45m"],
    [60, "1h"],
    [90, "1h 30m"],
    [1560, "1d 2h"],
    [1440, "1d"],
    [1445, "1d 5m"],
  ])("%i minutes is %s", (minutes, text) => {
    expect(formatDuration(minutes)).toBe(text);
  });
});

describe("timeColumn", () => {
  it("shows All day and no duration for an all-day event", () => {
    const { startTime, endTime } = toAllDayRange("2026-12-09", "2026-12-09");
    const event = makeEvent({ id: "e", is_all_day: true, start_time: startTime, end_time: endTime });
    expect(timeColumn(event, "2026-12-09", CHICAGO)).toEqual({ start: "All day", duration: null });
  });

  it("shows All day on each day of a multi-day all-day event", () => {
    const { startTime, endTime } = toAllDayRange("2026-12-09", "2026-12-11");
    const event = makeEvent({ id: "e", is_all_day: true, start_time: startTime, end_time: endTime });
    expect(timeColumn(event, "2026-12-10", CHICAGO)).toEqual({ start: "All day", duration: null });
  });

  it("shows the start time over a short duration", () => {
    expect(timeColumn(span("2026-12-09", "09:00", "2026-12-09", "09:45"), "2026-12-09", CHICAGO)).toEqual({
      start: "9:00 AM",
      duration: "45m",
    });
  });

  it("shows a long timed event's duration in hours and minutes", () => {
    expect(timeColumn(span("2026-12-09", "13:30", "2026-12-09", "17:00"), "2026-12-09", CHICAGO)).toEqual({
      start: "1:30 PM",
      duration: "3h 30m",
    });
  });

  describe("a timed event over several days", () => {
    const event = span("2026-12-09", "23:00", "2026-12-11", "01:00");

    it("shows the start and the whole duration on its first day", () => {
      expect(timeColumn(event, "2026-12-09", CHICAGO)).toEqual({ start: "11:00 PM", duration: "1d 2h" });
    });

    it("shows All day on a day in the middle", () => {
      expect(timeColumn(event, "2026-12-10", CHICAGO)).toEqual({ start: "All day", duration: null });
    });

    it("shows when it ends on its last day", () => {
      expect(timeColumn(event, "2026-12-11", CHICAGO)).toEqual({ start: "to 1:00 AM", duration: null });
    });
  });

  it("treats an end at exactly midnight as the same day, as the grid does", () => {
    expect(timeColumn(span("2026-12-09", "22:00", "2026-12-10", "00:00"), "2026-12-09", CHICAGO)).toEqual({
      start: "10:00 PM",
      duration: "2h",
    });
  });
});
