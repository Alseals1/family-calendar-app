import { describe, expect, it } from "vitest";
import { toCalendarView, toWeekStartsOn } from "./preferences";

describe("toWeekStartsOn", () => {
  it("returns 1 only for 1", () => {
    expect(toWeekStartsOn(1)).toBe(1);
  });

  it("falls back to Sunday for 0, null, undefined and out-of-range or odd values", () => {
    for (const value of [0, null, undefined, 2, -1, 0.5, "1", NaN]) {
      expect(toWeekStartsOn(value)).toBe(0);
    }
  });
});

describe("toCalendarView", () => {
  it("returns a known view", () => {
    expect(toCalendarView("month")).toBe("month");
    expect(toCalendarView("week")).toBe("week");
    expect(toCalendarView("agenda")).toBe("agenda");
  });

  it("falls back to month for null, unknown and wrong-case values", () => {
    for (const value of [null, undefined, "", "day", "WEEK", 1]) {
      expect(toCalendarView(value)).toBe("month");
    }
  });
});
