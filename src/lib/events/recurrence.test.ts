import { describe, expect, it } from "vitest";
import { makeEvent } from "./fixtures";
import {
  expandOccurrences,
  firstSeriesDateOnOrAfter,
  isSeriesDate,
  occurrenceDates,
  occurrenceKey,
  occurrenceTimes,
  repeatSummary,
  seriesAnchor,
  shiftDays,
} from "./recurrence";
import type { CalendarEvent } from "./schema";

// The same vectors as supabase/tests/13_recurring_schema.test.sql, so the TypeScript and the
// SQL twin agree on which dates a series falls on (D-24, D-27).

describe("isSeriesDate", () => {
  it.each([
    ["weekly", "2027-01-05", null, "2027-01-05", true],
    ["weekly", "2027-01-05", null, "2027-01-19", true],
    ["weekly", "2027-01-05", null, "2027-01-06", false],
    ["weekly", "2027-01-05", null, "2026-12-29", false],
    ["weekly", "2027-01-05", "2027-01-19", "2027-01-19", true],
    ["weekly", "2027-01-05", "2027-01-18", "2027-01-19", false],
    ["monthly", "2027-01-15", null, "2027-02-15", true],
    ["monthly", "2027-01-15", null, "2027-02-14", false],
    ["monthly", "2027-01-31", null, "2027-03-31", true],
    ["monthly", "2027-01-31", null, "2027-02-28", false],
    ["monthly", "2027-01-31", null, "2027-04-30", false],
    ["monthly", "2027-01-29", null, "2028-02-29", true],
    ["monthly", "2027-01-29", null, "2027-02-28", false],
  ] as const)("%s from %s until %s: %s is %s", (rule, anchor, until, date, expected) => {
    expect(isSeriesDate(rule, anchor, until, date)).toBe(expected);
  });
});

describe("firstSeriesDateOnOrAfter", () => {
  it("finds the next weekly date, the anchor before it, and null past the end", () => {
    expect(firstSeriesDateOnOrAfter("weekly", "2027-01-05", null, "2027-01-06")).toBe("2027-01-12");
    expect(firstSeriesDateOnOrAfter("weekly", "2027-01-05", null, "2026-12-01")).toBe("2027-01-05");
    expect(firstSeriesDateOnOrAfter("weekly", "2027-01-05", "2027-01-10", "2027-01-06")).toBeNull();
  });

  it("skips months without the day for a monthly 31st (D-27)", () => {
    expect(firstSeriesDateOnOrAfter("monthly", "2027-01-31", null, "2027-02-01")).toBe("2027-03-31");
    expect(firstSeriesDateOnOrAfter("monthly", "2027-01-15", null, "2027-01-15")).toBe("2027-01-15");
  });
});

describe("occurrenceDates", () => {
  it("lists weekly dates in an inclusive window and stops at the end date", () => {
    expect(occurrenceDates("weekly", "2027-01-05", "2027-01-26", "2027-01-01", "2027-02-28")).toEqual([
      "2027-01-05",
      "2027-01-12",
      "2027-01-19",
      "2027-01-26",
    ]);
  });

  it("lists monthly 31st dates, skipping the months without one", () => {
    expect(occurrenceDates("monthly", "2027-01-31", null, "2027-01-01", "2027-08-31")).toEqual([
      "2027-01-31",
      "2027-03-31",
      "2027-05-31",
      "2027-07-31",
      "2027-08-31",
    ]);
  });

  it("includes the window's edges", () => {
    expect(occurrenceDates("weekly", "2027-01-05", null, "2027-01-12", "2027-01-19")).toEqual([
      "2027-01-12",
      "2027-01-19",
    ]);
  });
});

describe("seriesAnchor and shiftDays", () => {
  it("anchors a timed series on its local date and an all-day one on its UTC date", () => {
    expect(seriesAnchor("2027-01-06T03:00:00Z", false, "America/New_York")).toBe("2027-01-05");
    expect(seriesAnchor("2027-01-06T00:00:00Z", true, "America/New_York")).toBe("2027-01-06");
  });

  it("keeps 17:00 New York across the March change (spring forward)", () => {
    expect(shiftDays("2027-03-09T22:00:00Z", 7, "America/New_York", false)).toBe("2027-03-16T21:00:00.000Z");
  });

  it("keeps 17:00 London across the October change (fall back)", () => {
    expect(shiftDays("2027-10-26T16:00:00Z", 7, "Europe/London", false)).toBe("2027-11-02T17:00:00.000Z");
  });

  it("keeps a half-hour zone's wall clock (Asia/Kolkata)", () => {
    expect(shiftDays("2027-01-05T12:30:00Z", 14, "Asia/Kolkata", false)).toBe("2027-01-19T12:30:00.000Z");
  });

  it("moves all-day dates by whole UTC days across DST", () => {
    expect(shiftDays("2027-03-09T00:00:00Z", 7, "America/New_York", true)).toBe("2027-03-16T00:00:00.000Z");
  });

  it("resolves a start inside a spring-forward gap to the hour after", () => {
    // 02:30 on 2027-03-14 does not exist in New York; it becomes 03:30 EDT (07:30 UTC).
    expect(shiftDays("2027-03-07T07:30:00Z", 7, "America/New_York", false)).toBe("2027-03-14T07:30:00.000Z");
  });
});

const weeklyNy: CalendarEvent = makeEvent({
  id: "series-ny",
  title: "Practice",
  start_time: "2027-03-02T22:00:00.000Z",
  end_time: "2027-03-02T23:30:00.000Z",
  seriesId: "series-ny",
  repeat: { rule: "weekly", until: null, timeZone: "America/New_York" },
  assignedMemberIds: ["m-kid1"],
});

describe("occurrenceTimes", () => {
  it("keeps the wall-clock start and end of a timed series", () => {
    expect(occurrenceTimes(weeklyNy, "2027-03-16")).toEqual({
      start_time: "2027-03-16T21:00:00.000Z",
      end_time: "2027-03-16T22:30:00.000Z",
    });
  });

  it("shifts the dates of an all-day series", () => {
    const allDay = makeEvent({
      id: "series-day",
      is_all_day: true,
      start_time: "2027-03-02T00:00:00.000Z",
      end_time: "2027-03-04T00:00:00.000Z",
      seriesId: "series-day",
      repeat: { rule: "weekly", until: null, timeZone: "America/New_York" },
    });
    expect(occurrenceTimes(allDay, "2027-03-16")).toEqual({
      start_time: "2027-03-16T00:00:00.000Z",
      end_time: "2027-03-18T00:00:00.000Z",
    });
  });
});

describe("expandOccurrences", () => {
  const march = { start: new Date("2027-03-01T05:00:00Z"), end: new Date("2027-04-01T04:00:00Z") };

  it("turns a master into one occurrence per date in the window, each with its own key", () => {
    const result = expandOccurrences({ singles: [], masters: [weeklyNy], overrides: [] }, march);
    expect(result.map((e) => e.occurrenceDate)).toEqual(["2027-03-02", "2027-03-09", "2027-03-16", "2027-03-23", "2027-03-30"]);
    expect(new Set(result.map((e) => e.key)).size).toBe(5);
    expect(result[2]).toMatchObject({
      id: "series-ny",
      key: occurrenceKey("series-ny", "2027-03-16"),
      seriesId: "series-ny",
      start_time: "2027-03-16T21:00:00.000Z",
      isCancelled: false,
      assignedMemberIds: ["m-kid1"],
      repeat: { rule: "weekly", until: null, timeZone: "America/New_York" },
    });
  });

  it("uses an override in place of its date, even when it moved out of the window", () => {
    const moved = makeEvent({
      id: "override-moved",
      title: "Moved to April",
      start_time: "2027-04-06T22:00:00.000Z",
      end_time: "2027-04-06T23:00:00.000Z",
      seriesId: "series-ny",
      occurrenceDate: "2027-03-09",
      repeat: weeklyNy.repeat,
    });
    const result = expandOccurrences({ singles: [], masters: [weeklyNy], overrides: [moved] }, march);
    expect(result.map((e) => e.occurrenceDate)).toEqual(["2027-03-02", "2027-03-16", "2027-03-23", "2027-03-30"]);
  });

  it("keeps a cancelled override at its time, with the series key", () => {
    const cancelled = makeEvent({
      id: "override-cancelled",
      title: "Practice",
      start_time: "2027-03-16T21:00:00.000Z",
      end_time: "2027-03-16T22:30:00.000Z",
      seriesId: "series-ny",
      occurrenceDate: "2027-03-16",
      isCancelled: true,
      repeat: weeklyNy.repeat,
    });
    const result = expandOccurrences({ singles: [], masters: [weeklyNy], overrides: [cancelled] }, march);
    const found = result.find((e) => e.occurrenceDate === "2027-03-16");
    expect(found).toMatchObject({ id: "override-cancelled", key: "series-ny:2027-03-16", isCancelled: true });
    expect(result).toHaveLength(5);
  });

  it("stops at the end date and starts at the first occurrence", () => {
    const ending = { ...weeklyNy, repeat: { rule: "weekly" as const, until: "2027-03-16", timeZone: "America/New_York" } };
    const result = expandOccurrences({ singles: [], masters: [ending], overrides: [] }, march);
    expect(result.map((e) => e.occurrenceDate)).toEqual(["2027-03-02", "2027-03-09", "2027-03-16"]);
  });

  it("includes an occurrence that started before the window and runs into it", () => {
    const longWeekly = makeEvent({
      id: "series-long",
      start_time: "2027-02-25T12:00:00.000Z",
      end_time: "2027-03-02T12:00:00.000Z",
      seriesId: "series-long",
      repeat: { rule: "weekly", until: null, timeZone: "UTC" },
    });
    const result = expandOccurrences({ singles: [], masters: [longWeekly], overrides: [] }, march);
    expect(result[0].occurrenceDate).toBe("2027-02-25");
  });

  it("merges singles and occurrences, earliest first, ties by key", () => {
    const single = makeEvent({ id: "single", start_time: "2027-03-09T22:00:00.000Z", end_time: "2027-03-09T23:00:00.000Z" });
    const result = expandOccurrences({ singles: [single], masters: [weeklyNy], overrides: [] }, march);
    expect(result.slice(0, 3).map((e) => e.key)).toEqual(["series-ny:2027-03-02", "series-ny:2027-03-09", "single"]);
  });
});

describe("repeatSummary", () => {
  it("names the weekday and the end date of a weekly series", () => {
    const event = { ...weeklyNy, occurrenceDate: "2027-03-16", repeat: { rule: "weekly" as const, until: "2027-06-29", timeZone: "UTC" } };
    expect(repeatSummary(event)).toBe("Repeats weekly on Tuesday until June 29, 2027");
  });

  it("names the day of a monthly series with no end date", () => {
    const event = makeEvent({
      id: "m",
      seriesId: "m",
      occurrenceDate: "2027-01-15",
      repeat: { rule: "monthly", until: null, timeZone: "UTC" },
    });
    expect(repeatSummary(event)).toBe("Repeats monthly on day 15");
  });

  it("is null for a single event", () => {
    expect(repeatSummary(makeEvent({ id: "s" }))).toBeNull();
  });
});
