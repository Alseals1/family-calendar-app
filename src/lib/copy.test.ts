import { describe, expect, it } from "vitest";
import { CALENDAR_COPY, VISIBILITY_LABELS } from "./copy";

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
