import { describe, expect, it } from "vitest";
import { formatCreated, formatLastSeen, formatUpdated } from "./link-times";

const TZ = "America/Chicago";
const NOW = new Date("2026-12-21T20:00:00Z"); // 2:00 PM in Chicago

describe("display link times", () => {
  it("shows the created date in the viewer's zone", () => {
    expect(formatCreated("2026-12-21T03:00:00Z", TZ)).toBe("Dec 20");
  });

  it("shows the time for a visit today and the date for an earlier one", () => {
    expect(formatLastSeen("2026-12-21T14:05:00Z", NOW, TZ)).toBe("8:05 AM");
    expect(formatLastSeen("2026-12-21T03:00:00Z", NOW, TZ)).toBe("Dec 20");
  });
});

describe("formatUpdated", () => {
  it("shows the time, with the date once it is from an earlier day", () => {
    expect(formatUpdated(new Date("2026-12-21T14:05:00Z"), NOW, TZ)).toBe("8:05 AM");
    expect(formatUpdated(new Date("2026-12-20T14:05:00Z"), NOW, TZ)).toBe("Dec 20, 8:05 AM");
  });
});
