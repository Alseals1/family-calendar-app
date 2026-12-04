import { describe, expect, it } from "vitest";
import { monthLoadRange } from "./window";

describe("monthLoadRange", () => {
  it("pads the month by 8 days on each side", () => {
    const { start, end } = monthLoadRange("2026-11", new Date("2026-12-04T01:51:00Z"));
    expect(start.toISOString()).toBe("2026-10-24T00:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-09T00:00:00.000Z");
  });

  it("with no month spans the previous, current and next UTC months", () => {
    const { start, end } = monthLoadRange(null, new Date("2026-12-04T01:51:00Z"));
    expect(start.toISOString()).toBe("2026-10-24T00:00:00.000Z");
    expect(end.toISOString()).toBe("2027-02-09T00:00:00.000Z");
  });

  it("wraps the year in January and December", () => {
    const january = monthLoadRange("2027-01", new Date());
    expect(january.start.toISOString()).toBe("2026-12-24T00:00:00.000Z");
    expect(january.end.toISOString()).toBe("2027-02-09T00:00:00.000Z");
    const december = monthLoadRange("2026-12", new Date());
    expect(december.start.toISOString()).toBe("2026-11-23T00:00:00.000Z");
    expect(december.end.toISOString()).toBe("2027-01-09T00:00:00.000Z");
  });
});
