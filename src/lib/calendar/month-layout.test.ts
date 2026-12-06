import { describe, expect, it } from "vitest";
import { toAllDayRange } from "@/lib/dates/all-day";
import { makeEvent } from "@/lib/events/fixtures";
import { eventsOnDay, hiddenCounts, layoutWeek } from "./month-layout";

// The week of Sun 2026-11-01 to Sat 2026-11-07.
const WEEK = ["2026-11-01", "2026-11-02", "2026-11-03", "2026-11-04", "2026-11-05", "2026-11-06", "2026-11-07"];
const CHICAGO = "America/Chicago";

function allDay(id: string, startDate: string, endDate: string) {
  const { startTime, endTime } = toAllDayRange(startDate, endDate);
  return makeEvent({ id, is_all_day: true, start_time: startTime, end_time: endTime });
}

function timed(id: string, start: string, end: string, title = id) {
  return makeEvent({ id, title, start_time: start, end_time: end });
}

describe("layoutWeek", () => {
  it("places a timed event on its local day in one lane", () => {
    // 15:00Z is 9:00 AM in Chicago on Wed 11-04.
    const [segment] = layoutWeek(WEEK, [timed("a", "2026-11-04T15:00:00Z", "2026-11-04T16:00:00Z")], CHICAGO);
    expect(segment).toMatchObject({ startCol: 3, span: 1, lane: 0, continuesBefore: false, continuesAfter: false });
  });

  it("puts a late-night UTC event on the previous local day", () => {
    // 03:00Z on 11-04 is Tue 11-03 in Chicago, and Wed 11-04 in Tokyo.
    const event = timed("a", "2026-11-04T03:00:00Z", "2026-11-04T04:00:00Z");
    expect(layoutWeek(WEEK, [event], CHICAGO)[0].startCol).toBe(2);
    expect(layoutWeek(WEEK, [event], "Asia/Tokyo")[0].startCol).toBe(3);
  });

  it("never shifts an all-day event", () => {
    for (const timeZone of [CHICAGO, "Asia/Tokyo"]) {
      const [segment] = layoutWeek(WEEK, [allDay("a", "2026-11-04", "2026-11-06")], timeZone);
      expect(segment).toMatchObject({ startCol: 3, span: 3 });
    }
  });

  it("clips an event that starts before the week", () => {
    const [segment] = layoutWeek(WEEK, [allDay("a", "2026-10-30", "2026-11-02")], CHICAGO);
    expect(segment).toMatchObject({ startCol: 0, span: 2, continuesBefore: true, continuesAfter: false });
  });

  it("clips an event that ends after the week", () => {
    const [segment] = layoutWeek(WEEK, [allDay("a", "2026-11-06", "2026-11-09")], CHICAGO);
    expect(segment).toMatchObject({ startCol: 5, span: 2, continuesBefore: false, continuesAfter: true });
  });

  it("gives no segment to an event outside the week", () => {
    expect(layoutWeek(WEEK, [allDay("a", "2026-11-08", "2026-11-09")], CHICAGO)).toEqual([]);
  });

  it("puts overlapping events in different lanes and reuses a free lane", () => {
    const events = [
      allDay("long", "2026-11-02", "2026-11-04"),
      allDay("mid", "2026-11-03", "2026-11-03"),
      allDay("later", "2026-11-05", "2026-11-05"),
    ];
    const byId = Object.fromEntries(layoutWeek(WEEK, events, CHICAGO).map((s) => [s.event.id, s.lane]));
    expect(byId).toEqual({ long: 0, mid: 1, later: 0 });
  });

  it("sorts by start column, longer span, all-day, start time, title, then id", () => {
    const events = [
      timed("t-late", "2026-11-03T20:00:00Z", "2026-11-03T21:00:00Z"),
      timed("t-early", "2026-11-03T15:00:00Z", "2026-11-03T16:00:00Z"),
      allDay("all-day", "2026-11-03", "2026-11-03"),
      allDay("wide", "2026-11-03", "2026-11-04"),
      timed("b-same", "2026-11-03T18:00:00Z", "2026-11-03T19:00:00Z", "Same"),
      timed("a-same", "2026-11-03T18:00:00Z", "2026-11-03T19:00:00Z", "Same"),
      timed("earlier-day", "2026-11-02T15:00:00Z", "2026-11-02T16:00:00Z"),
    ];
    const order = layoutWeek(WEEK, events, CHICAGO).map((s) => s.event.id);
    expect(order).toEqual(["earlier-day", "wide", "all-day", "t-early", "a-same", "b-same", "t-late"]);
  });
});

describe("occurrence keys (T21)", () => {
  it("breaks a full tie by key, so occurrences sharing an id keep a stable order", () => {
    const base = timed("series", "2026-11-03T18:00:00Z", "2026-11-03T19:00:00Z", "Same");
    const events = [{ ...base, key: "series:b" }, { ...base, key: "series:a" }];
    expect(layoutWeek(WEEK, events, CHICAGO).map((s) => s.event.key)).toEqual(["series:a", "series:b"]);
  });
});

describe("hiddenCounts", () => {
  it("counts the events in hidden lanes on each day", () => {
    const events = Array.from({ length: 5 }, (_, i) =>
      timed(`e${i}`, `2026-11-04T1${i}:00:00Z`, `2026-11-04T1${i}:30:00Z`),
    );
    const segments = layoutWeek(WEEK, events, CHICAGO);
    expect(hiddenCounts(segments, 3)).toEqual([0, 0, 0, 2, 0, 0, 0]);
    expect(hiddenCounts(segments, 2)).toEqual([0, 0, 0, 3, 0, 0, 0]);
    expect(hiddenCounts(segments, 5)).toEqual([0, 0, 0, 0, 0, 0, 0]);
  });

  it("counts a hidden multi-day bar on each day it covers", () => {
    const events = [
      allDay("a", "2026-11-03", "2026-11-05"),
      allDay("b", "2026-11-03", "2026-11-05"),
      allDay("c", "2026-11-03", "2026-11-05"),
    ];
    expect(hiddenCounts(layoutWeek(WEEK, events, CHICAGO), 2)).toEqual([0, 0, 1, 1, 1, 0, 0]);
  });
});

describe("eventsOnDay", () => {
  it("lists all-day and multi-day events first, then timed events by start", () => {
    const events = [
      timed("late", "2026-11-04T20:00:00Z", "2026-11-04T21:00:00Z"),
      allDay("all-day", "2026-11-04", "2026-11-04"),
      timed("early", "2026-11-04T15:00:00Z", "2026-11-04T16:00:00Z"),
      allDay("span", "2026-11-03", "2026-11-05"),
      timed("other-day", "2026-11-05T15:00:00Z", "2026-11-05T16:00:00Z"),
    ];
    expect(eventsOnDay(events, "2026-11-04", CHICAGO).map((e) => e.id)).toEqual([
      "span",
      "all-day",
      "early",
      "late",
    ]);
  });
});
