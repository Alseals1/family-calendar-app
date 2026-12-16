import { describe, expect, it } from "vitest";
import { FEED_ERROR_KEYS } from "@/lib/feeds/errors";
import { CALENDAR_COPY, FEED_COPY, VISIBILITY_LABELS } from "./copy";

describe("CALENDAR_COPY.eventLabel", () => {
  it("starts with the title and the time it shows", () => {
    expect(CALENDAR_COPY.eventLabel("Dentist", "3:00 PM")).toBe("Dentist, 3:00 PM");
  });

  it("ends a private event's name with the exact PRD label", () => {
    expect(CALENDAR_COPY.eventLabel("Dentist", "3:00 PM", { private: true })).toBe(
      `Dentist, 3:00 PM, ${VISIBILITY_LABELS.private}`,
    );
  });

  it("puts the private label after the repeat and keeps Cancelled first", () => {
    expect(
      CALENDAR_COPY.eventLabel("Piano", "5:00 PM", { cancelled: true, repeats: "repeats weekly", private: true }),
    ).toBe(`Cancelled Piano, 5:00 PM, repeats weekly, ${VISIBILITY_LABELS.private}`);
  });

  it("adds nothing for a shared or family event", () => {
    expect(CALENDAR_COPY.eventLabel("Dentist", "3:00 PM", { private: false })).toBe("Dentist, 3:00 PM");
  });
});

describe("FEED_COPY (T23, #78)", () => {
  it("has plain copy for every stable feed error key", () => {
    for (const key of FEED_ERROR_KEYS) {
      expect(FEED_COPY.errors[key]).toMatch(/\S/);
    }
    expect(Object.keys(FEED_COPY.errors).sort()).toEqual([...FEED_ERROR_KEYS].sort());
  });

  it("names the source of an imported event, visibly and in accessible names", () => {
    expect(FEED_COPY.importedFrom("Example School")).toBe("Imported from Example School");
    expect(FEED_COPY.importedFromLabel("Example School")).toBe("imported from Example School");
  });

  it("says when a feed can be refreshed again", () => {
    expect(FEED_COPY.tooSoon(1)).toBe("You can refresh this calendar again in 1 minute.");
    expect(FEED_COPY.tooSoon(4)).toBe("You can refresh this calendar again in 4 minutes.");
  });

  it("says who added a feed and when it was last refreshed", () => {
    expect(FEED_COPY.addedBy("Sam")).toBe("Added by Sam");
    expect(FEED_COPY.lastRefreshed("Dec 16, 3:00 PM")).toBe("Last refreshed Dec 16, 3:00 PM");
    expect(FEED_COPY.neverRefreshed).toMatch(/\S/);
  });
});

describe("CALENDAR_COPY.eventLabel with an imported source (T23, #78)", () => {
  it("puts the source after the repeat", () => {
    expect(CALENDAR_COPY.eventLabel("Practice", "4:00 PM", { repeats: "repeats weekly", imported: "imported from Club" })).toBe(
      "Practice, 4:00 PM, repeats weekly, imported from Club",
    );
  });
});
