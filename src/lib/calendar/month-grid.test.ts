import { describe, expect, it } from "vitest";
import { getVisibleRange } from "@/lib/dates/ranges";
import { addMonths, localDateKey, monthGrid, monthOf, newEventDate, parseMonthKey } from "./month-grid";

describe("parseMonthKey", () => {
  it("accepts yyyy-MM", () => {
    expect(parseMonthKey("2026-11")).toBe("2026-11");
  });

  it("returns null for anything else", () => {
    expect(parseMonthKey(undefined)).toBeNull();
    expect(parseMonthKey("2026-13")).toBeNull();
    expect(parseMonthKey("2026-00")).toBeNull();
    expect(parseMonthKey("2026-1")).toBeNull();
    expect(parseMonthKey("abc")).toBeNull();
    expect(parseMonthKey(["2026-11", "2026-12"])).toBeNull();
  });
});

describe("addMonths and monthOf", () => {
  it("steps across year boundaries", () => {
    expect(addMonths("2026-12", 1)).toBe("2027-01");
    expect(addMonths("2026-01", -1)).toBe("2025-12");
    expect(addMonths("2026-11", 0)).toBe("2026-11");
  });

  it("takes the month of a date", () => {
    expect(monthOf("2026-11-18")).toBe("2026-11");
  });
});

describe("localDateKey", () => {
  it("is the local day in the given zone", () => {
    const instant = new Date("2026-11-10T03:00:00Z");
    expect(localDateKey(instant, "America/Chicago")).toBe("2026-11-09");
    expect(localDateKey(instant, "Asia/Tokyo")).toBe("2026-11-10");
  });
});

describe("monthGrid", () => {
  const cases = [
    { month: "2026-11", weekStartsOn: 0, weeks: 5, first: "2026-11-01", last: "2026-12-05" },
    { month: "2026-11", weekStartsOn: 1, weeks: 6, first: "2026-10-26", last: "2026-12-06" },
    { month: "2026-06", weekStartsOn: 1, weeks: 5, first: "2026-06-01", last: "2026-07-05" },
    { month: "2026-06", weekStartsOn: 0, weeks: 5, first: "2026-05-31", last: "2026-07-04" },
  ] as const;

  for (const c of cases) {
    it(`${c.month} starting on ${c.weekStartsOn === 0 ? "Sunday" : "Monday"} has ${c.weeks} weeks`, () => {
      const grid = monthGrid(c.month, c.weekStartsOn);
      expect(grid).toHaveLength(c.weeks);
      for (const week of grid) expect(week).toHaveLength(7);
      expect(grid[0][0]).toBe(c.first);
      expect(grid.at(-1)?.at(-1)).toBe(c.last);
    });

    for (const timeZone of ["America/Chicago", "Asia/Tokyo"]) {
      it(`${c.month} (week start ${c.weekStartsOn}) matches getVisibleRange in ${timeZone}`, () => {
        const grid = monthGrid(c.month, c.weekStartsOn);
        const noon = new Date(`${c.month}-15T12:00:00Z`);
        const { start, end } = getVisibleRange("month", noon, c.weekStartsOn, timeZone);
        expect(localDateKey(start, timeZone)).toBe(grid[0][0]);
        expect(localDateKey(new Date(end.getTime() - 1), timeZone)).toBe(grid.at(-1)?.at(-1));
      });
    }
  }

  it("has consecutive days", () => {
    const days = monthGrid("2026-02", 0).flat();
    expect(days[0]).toBe("2026-02-01");
    expect(days).toHaveLength(28);
    expect(days.at(-1)).toBe("2026-02-28");
  });
});

describe("newEventDate", () => {
  it("uses the selected day when it is in the shown month", () => {
    expect(newEventDate({ selected: "2026-11-20", today: "2026-11-18", month: "2026-11" })).toBe("2026-11-20");
    expect(newEventDate({ selected: "2026-12-02", today: "2026-11-18", month: "2026-12" })).toBe("2026-12-02");
  });

  it("falls back to the default date in the current month", () => {
    expect(newEventDate({ selected: null, today: "2026-11-18", month: "2026-11" })).toBeUndefined();
    expect(newEventDate({ selected: "2026-12-02", today: "2026-11-18", month: "2026-11" })).toBeUndefined();
  });

  it("uses the 1st of any other month", () => {
    expect(newEventDate({ selected: null, today: "2026-11-18", month: "2027-01" })).toBe("2027-01-01");
    expect(newEventDate({ selected: "2026-11-20", today: "2026-11-18", month: "2026-12" })).toBe("2026-12-01");
  });
});
