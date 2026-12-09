import { describe, expect, it } from "vitest";
import { dayLabel, dayNumber, dayTag, hourLabel, monthLabel, weekTag, weekdayLabels, weekHeaderLabel, weekRangeLabel } from "./labels";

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

describe("weekRangeLabel", () => {
  it("names a range inside one year with the year once", () => {
    expect(weekRangeLabel("2026-11-29", "2026-12-05")).toBe("Nov 29 – Dec 5, 2026");
    expect(weekRangeLabel("2026-12-03", "2027-01-01")).toBe("Dec 3, 2026 – Jan 1, 2027");
  });

  it("names a range across a year with the year on both sides", () => {
    expect(weekRangeLabel("2026-12-27", "2027-01-02")).toBe("Dec 27, 2026 – Jan 2, 2027");
  });
});

describe("hourLabel", () => {
  it("names the hours of the day", () => {
    expect(hourLabel(0)).toBe("12 AM");
    expect(hourLabel(7)).toBe("7 AM");
    expect(hourLabel(12)).toBe("12 PM");
    expect(hourLabel(23)).toBe("11 PM");
  });

  it("names a week header starting with the visible weekday and number (WCAG 2.5.3)", () => {
    expect(weekHeaderLabel("2026-11-03", "Tue")).toBe("Tue 3, New event on Tuesday, November 3, 2026");
  });

  it("gives the ISO week tag, with the year edge", () => {
    expect(weekTag("2026-12-09")).toBe("W50");
    expect(weekTag("2026-01-05")).toBe("W02");
    // 2026 has 53 ISO weeks: Dec 31, 2026 and Jan 1, 2027 are both in W53.
    expect(weekTag("2026-12-31")).toBe("W53");
    expect(weekTag("2027-01-01")).toBe("W53");
  });

  it("gives a short day tag for the Home date header and day groups", () => {
    expect(dayTag("2026-12-09")).toBe("Wed, Dec 9");
    expect(dayTag("2026-12-10")).toBe("Thu, Dec 10");
  });
});
