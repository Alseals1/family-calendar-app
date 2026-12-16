import { describe, expect, it } from "vitest";
import { formatRefreshedAt } from "./format";

describe("formatRefreshedAt", () => {
  it("shows the date and time in the viewer's zone", () => {
    expect(formatRefreshedAt("2026-12-16T21:05:00.000Z", "America/Chicago")).toBe("Dec 16, 3:05 PM");
    expect(formatRefreshedAt("2026-12-16T23:30:00.000Z", "Asia/Tokyo")).toBe("Dec 17, 8:30 AM");
  });
});
