import { describe, expect, it } from "vitest";
import { dayLabel, dayNumber, monthLabel, weekdayLabels } from "./labels";

describe("calendar labels", () => {
  it("names a month", () => {
    expect(monthLabel("2026-11")).toBe("November 2026");
  });

  it("names a day in full", () => {
    expect(dayLabel("2026-11-03")).toBe("Tuesday, November 3, 2026");
  });

  it("gives the day of the month as a number", () => {
    expect(dayNumber("2026-11-03")).toBe(3);
    expect(dayNumber("2026-11-30")).toBe(30);
  });

  it("lists the weekday headers from the week start", () => {
    expect(weekdayLabels(0)).toEqual(["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]);
    expect(weekdayLabels(1)).toEqual(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]);
  });
});
