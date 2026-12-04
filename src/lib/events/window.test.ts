import { describe, expect, it } from "vitest";
import { upcomingWindow } from "./window";

describe("upcomingWindow", () => {
  it("runs from one day before to sixty days after now", () => {
    const { start, end } = upcomingWindow(new Date("2026-12-03T14:10:00Z"));
    expect(start.toISOString()).toBe("2026-12-02T14:10:00.000Z");
    expect(end.toISOString()).toBe("2027-02-01T14:10:00.000Z");
  });

  it("defaults to the current time", () => {
    const before = Date.now();
    const { start } = upcomingWindow();
    expect(start.getTime()).toBeGreaterThanOrEqual(before - 86_400_000);
  });
});
