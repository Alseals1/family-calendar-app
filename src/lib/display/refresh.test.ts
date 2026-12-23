import { describe, expect, it } from "vitest";
import { backoffDelay, nextRefreshDelay } from "./refresh";

const SECOND = 1000;
const MINUTE = 60 * SECOND;
const TZ = "America/Chicago";

describe("nextRefreshDelay", () => {
  it("is 5 minutes during the day", () => {
    expect(nextRefreshDelay(new Date("2026-12-21T20:00:00Z"), TZ)).toBe(5 * MINUTE);
  });

  it("is 2 seconds after local midnight when that comes first", () => {
    expect(nextRefreshDelay(new Date("2026-12-22T05:58:00Z"), TZ)).toBe(2 * MINUTE + 2 * SECOND);
    expect(nextRefreshDelay(new Date("2026-12-22T05:59:59.500Z"), TZ)).toBe(2.5 * SECOND);
  });

  it("is 5 minutes at midnight itself", () => {
    expect(nextRefreshDelay(new Date("2026-12-22T06:00:02Z"), TZ)).toBe(5 * MINUTE);
  });

  it("finds midnight on the nights the clocks change", () => {
    // Nov 1 2026 has 25 hours in Chicago and ends at 06:00Z; Mar 8 has 23 and ends at 05:00Z.
    expect(nextRefreshDelay(new Date("2026-11-02T05:59:00Z"), TZ)).toBe(MINUTE + 2 * SECOND);
    expect(nextRefreshDelay(new Date("2026-03-09T04:59:00Z"), TZ)).toBe(MINUTE + 2 * SECOND);
  });
});

describe("backoffDelay", () => {
  it("doubles from 30 seconds and stops at 5 minutes", () => {
    expect([1, 2, 3, 4, 5, 6, 50].map((n) => backoffDelay(n) / SECOND)).toEqual([30, 60, 120, 240, 300, 300, 300]);
  });
});
