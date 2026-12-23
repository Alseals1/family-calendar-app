import { describe, expect, it } from "vitest";
import { displayWindow } from "./window";

const HOUR = 3_600_000;

describe("displayWindow", () => {
  it.each([
    ["America/Chicago", "2026-12-21T20:00:00Z", "2026-12-21T06:00:00.000Z", "2026-12-29T06:00:00.000Z"],
    // UTC+14: it is already the 22nd there.
    ["Pacific/Kiritimati", "2026-12-21T20:00:00Z", "2026-12-21T10:00:00.000Z", "2026-12-29T10:00:00.000Z"],
    // UTC-11: it is still the 20th there.
    ["Pacific/Pago_Pago", "2026-12-21T05:00:00Z", "2026-12-20T11:00:00.000Z", "2026-12-28T11:00:00.000Z"],
  ])("runs from local midnight today for 8 days in %s", (timeZone, now, start, end) => {
    const range = displayWindow(new Date(now), timeZone);
    expect(range.start.toISOString()).toBe(start);
    expect(range.end.toISOString()).toBe(end);
  });

  it("is an hour longer or shorter in a week the clocks change, never more", () => {
    const length = (now: string) => {
      const { start, end } = displayWindow(new Date(now), "America/Chicago");
      return (end.getTime() - start.getTime()) / HOUR;
    };
    expect(length("2026-10-30T12:00:00Z")).toBe(8 * 24 + 1);
    expect(length("2026-03-05T12:00:00Z")).toBe(8 * 24 - 1);
  });
});
