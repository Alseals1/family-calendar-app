import { describe, expect, it } from "vitest";
import { toAllDayRange } from "@/lib/dates/all-day";
import { localDateTimeToUtc } from "@/lib/dates/zoned";
import { makeEvent } from "@/lib/events/fixtures";
import type { CalendarEvent } from "@/lib/events/schema";
import { GRID_SCROLL_HOUR, initialScrollHour, isLongEvent, layoutDay, MIN_EVENT_MINUTES } from "./day-layout";

const CHICAGO = "America/Chicago";
const TOKYO = "Asia/Tokyo";

/** A timed event from local wall times in a zone (the end may be on a later date). */
function timed(id: string, zone: string, startDate: string, start: string, endDate: string, end: string) {
  return makeEvent({
    id,
    start_time: localDateTimeToUtc(startDate, start, zone),
    end_time: localDateTimeToUtc(endDate, end, zone),
  });
}

const sameDay = (id: string, zone: string, date: string, start: string, end: string) =>
  timed(id, zone, date, start, date, end);

describe("layoutDay placement", () => {
  it("places an event by its local start and end minutes in Chicago", () => {
    const [block] = layoutDay([sameDay("a", CHICAGO, "2026-12-03", "10:00", "11:30")], "2026-12-03", CHICAGO);
    expect(block).toMatchObject({ startMinutes: 600, endMinutes: 690, column: 0, columns: 1 });
  });

  it("puts the same instant on the next day, at another time, in Tokyo", () => {
    const event = sameDay("a", CHICAGO, "2026-12-03", "10:00", "11:30"); // 16:00Z, 01:00 Dec 4 in Tokyo
    expect(layoutDay([event], "2026-12-03", TOKYO)).toEqual([]);
    const [block] = layoutDay([event], "2026-12-04", TOKYO);
    expect(block).toMatchObject({ startMinutes: 60, endMinutes: 150 });
  });

  it("keeps only the events of the given day", () => {
    const events = [
      sameDay("mon", CHICAGO, "2026-12-07", "09:00", "10:00"),
      sameDay("tue", CHICAGO, "2026-12-08", "09:00", "10:00"),
    ];
    expect(layoutDay(events, "2026-12-08", CHICAGO).map((b) => b.event.id)).toEqual(["tue"]);
  });

  it("shows a 10-minute event as the minimum height", () => {
    const [block] = layoutDay([sameDay("a", CHICAGO, "2026-12-03", "12:00", "12:10")], "2026-12-03", CHICAGO);
    expect(MIN_EVENT_MINUTES).toBe(30);
    expect(block.startMinutes).toBe(720);
    expect(block.endMinutes).toBe(750);
  });

  it("counts an event that ends at local midnight as ending at 1440", () => {
    const event = timed("a", CHICAGO, "2026-12-03", "22:00", "2026-12-04", "00:00");
    const [block] = layoutDay([event], "2026-12-03", CHICAGO);
    expect(block).toMatchObject({ startMinutes: 1320, endMinutes: 1440 });
  });

  it("never runs past midnight, even for a short event late in the day", () => {
    const event = timed("a", CHICAGO, "2026-12-03", "23:50", "2026-12-04", "00:00");
    const [block] = layoutDay([event], "2026-12-03", CHICAGO);
    expect(block).toMatchObject({ startMinutes: 1430, endMinutes: 1440 });
  });

  it("excludes all-day and multi-day events", () => {
    const { startTime, endTime } = toAllDayRange("2026-12-03", "2026-12-03");
    const allDay = makeEvent({ id: "all", is_all_day: true, start_time: startTime, end_time: endTime });
    const multi = timed("multi", CHICAGO, "2026-12-03", "20:00", "2026-12-04", "08:00");
    expect(layoutDay([allDay, multi], "2026-12-03", CHICAGO)).toEqual([]);
    expect(layoutDay([allDay, multi], "2026-12-04", CHICAGO)).toEqual([]);
  });

  it("gives a non-negative height on the fall-back day (1:30 CDT to 1:15 CST)", () => {
    const event = makeEvent({
      id: "dst",
      start_time: "2026-11-01T06:30:00.000Z", // 1:30 CDT
      end_time: "2026-11-01T07:15:00.000Z", // 1:15 CST, after the clocks went back
    });
    const [block] = layoutDay([event], "2026-11-01", CHICAGO);
    expect(block.endMinutes - block.startMinutes).toBeGreaterThanOrEqual(MIN_EVENT_MINUTES);
  });

  it("places an event after the spring-forward gap by wall-clock time", () => {
    const event = sameDay("dst", CHICAGO, "2026-03-08", "08:00", "09:00");
    const [block] = layoutDay([event], "2026-03-08", CHICAGO);
    expect(block).toMatchObject({ startMinutes: 480, endMinutes: 540 });
  });
});

describe("layoutDay overlaps", () => {
  const at = (id: string, start: string, end: string) => sameDay(id, CHICAGO, "2026-12-03", start, end);
  const columns = (events: CalendarEvent[]) =>
    Object.fromEntries(layoutDay(events, "2026-12-03", CHICAGO).map((b) => [b.event.id, [b.column, b.columns]]));

  it("splits two overlapping events into columns 0 and 1 of 2", () => {
    expect(columns([at("a", "09:00", "10:00"), at("b", "09:30", "10:30")])).toEqual({ a: [0, 2], b: [1, 2] });
  });

  it("uses 2 columns for a chain where the first and last do not overlap", () => {
    const result = columns([at("a", "09:00", "10:00"), at("b", "09:30", "11:00"), at("c", "10:30", "11:30")]);
    expect(result).toEqual({ a: [0, 2], b: [1, 2], c: [0, 2] });
  });

  it("does not treat back-to-back events as overlapping", () => {
    expect(columns([at("a", "09:00", "10:00"), at("b", "10:00", "11:00")])).toEqual({ a: [0, 1], b: [0, 1] });
  });

  it("counts the minimum height when deciding an overlap", () => {
    // a runs 9:00-9:10 but is drawn to 9:30, so b at 9:20 shares the width.
    expect(columns([at("a", "09:00", "09:10"), at("b", "09:20", "10:00")])).toEqual({ a: [0, 2], b: [1, 2] });
  });

  it("gives separate clusters their own widths", () => {
    const result = columns([at("a", "09:00", "10:00"), at("b", "09:30", "10:30"), at("c", "13:00", "14:00")]);
    expect(result.c).toEqual([0, 1]);
  });

  it("returns blocks in start order", () => {
    const blocks = layoutDay([at("late", "15:00", "16:00"), at("early", "08:00", "09:00")], "2026-12-03", CHICAGO);
    expect(blocks.map((b) => b.event.id)).toEqual(["early", "late"]);
  });
});

describe("isLongEvent", () => {
  it("is true for all-day and multi-day events, false for a one-day timed event", () => {
    const { startTime, endTime } = toAllDayRange("2026-12-03", "2026-12-03");
    expect(isLongEvent(makeEvent({ id: "a", is_all_day: true, start_time: startTime, end_time: endTime }), CHICAGO)).toBe(true);
    expect(isLongEvent(timed("m", CHICAGO, "2026-12-03", "20:00", "2026-12-04", "08:00"), CHICAGO)).toBe(true);
    expect(isLongEvent(sameDay("t", CHICAGO, "2026-12-03", "09:00", "10:00"), CHICAGO)).toBe(false);
  });
});

describe("initialScrollHour", () => {
  const blocks = (start: string, end: string) =>
    layoutDay([sameDay("a", CHICAGO, "2026-12-03", start, end)], "2026-12-03", CHICAGO);

  it("is 7 AM with no events or only later ones", () => {
    expect(GRID_SCROLL_HOUR).toBe(7);
    expect(initialScrollHour([])).toBe(7);
    expect(initialScrollHour([[], blocks("09:00", "10:00")])).toBe(7);
  });

  it("is the earliest event's hour when that is before 7 AM", () => {
    expect(initialScrollHour([blocks("09:00", "10:00"), blocks("05:30", "06:00")])).toBe(5);
  });
});
