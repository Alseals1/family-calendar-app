import { describe, expect, it } from "vitest";
import { localDateTimeToUtc } from "@/lib/dates/zoned";
import { CALENDAR_COPY } from "@/lib/copy";
import { makeEvent } from "./fixtures";
import { eventLabelParts, formatDayTime, formatEventTime, formatEventWhen, formatOverlapWhen } from "./format";

const allDay = (start: string, end: string) =>
  makeEvent({ id: "a", is_all_day: true, start_time: start, end_time: end });

describe("formatEventWhen", () => {
  it.each(["America/Los_Angeles", "Pacific/Auckland", "UTC"])(
    "shows a one-day all-day event on its stored date in %s",
    (zone) => {
      const event = allDay("2026-12-03T00:00:00.000Z", "2026-12-04T00:00:00.000Z");
      expect(formatEventWhen(event, zone)).toBe("Thu, Dec 3, 2026 · All day");
    },
  );

  it.each(["America/Los_Angeles", "Pacific/Auckland"])(
    "shows a multi-day all-day range with the inclusive end date in %s",
    (zone) => {
      const event = allDay("2026-12-03T00:00:00.000Z", "2026-12-06T00:00:00.000Z");
      expect(formatEventWhen(event, zone)).toBe("Thu, Dec 3 – Sat, Dec 5, 2026 · All day");
    },
  );

  it("shows a timed event on one day with start and end times", () => {
    const event = makeEvent({
      id: "t",
      start_time: "2026-12-03T14:00:00.000Z",
      end_time: "2026-12-03T15:00:00.000Z",
    });
    expect(formatEventWhen(event, "America/New_York")).toBe("Thu, Dec 3, 2026 · 9:00 AM – 10:00 AM");
    expect(formatEventWhen(event, "UTC")).toBe("Thu, Dec 3, 2026 · 2:00 PM – 3:00 PM");
  });

  it("shows both days when a timed event crosses midnight", () => {
    const event = makeEvent({
      id: "t",
      start_time: "2026-12-03T21:00:00.000Z",
      end_time: "2026-12-04T01:00:00.000Z",
    });
    expect(formatEventWhen(event, "UTC")).toBe("Thu, Dec 3, 9:00 PM – Fri, Dec 4, 1:00 AM");
  });
});

describe("formatEventTime", () => {
  it("is short enough for a list row", () => {
    const timed = makeEvent({
      id: "t",
      start_time: "2026-12-03T14:00:00.000Z",
      end_time: "2026-12-03T15:00:00.000Z",
    });
    expect(formatEventTime(timed, "America/New_York")).toBe("Thu, Dec 3 · 9:00 AM");
    expect(formatEventTime(allDay("2026-12-03T00:00:00.000Z", "2026-12-04T00:00:00.000Z"), "Pacific/Auckland")).toBe(
      "Thu, Dec 3 · All day",
    );
  });
});

describe("formatDayTime", () => {
  it.each(["America/Los_Angeles", "Pacific/Auckland"])("says All day for an all-day event in %s", (zone) => {
    const event = allDay("2026-12-03T00:00:00.000Z", "2026-12-04T00:00:00.000Z");
    expect(formatDayTime(event, zone)).toBe("All day");
    const multi = allDay("2026-12-03T00:00:00.000Z", "2026-12-06T00:00:00.000Z");
    expect(formatDayTime(multi, zone)).toBe("All day");
  });

  it("shows the start and end times of a timed event within one day", () => {
    const event = makeEvent({ id: "t", start_time: "2026-12-03T14:00:00.000Z", end_time: "2026-12-03T15:30:00.000Z" });
    expect(formatDayTime(event, "America/Chicago")).toBe("8:00 AM – 9:30 AM");
    expect(formatDayTime(event, "Asia/Kolkata")).toBe("7:30 PM – 9:00 PM");
    // In Tokyo the same event crosses local midnight, so it shows both days.
    expect(formatDayTime(event, "Asia/Tokyo")).toBe("Thu, Dec 3, 11:00 PM – Fri, Dec 4, 12:30 AM");
  });

  it("treats an event that ends at local midnight as within one day", () => {
    // 11 PM to 12 AM the next day in Chicago (CST, UTC-6).
    const event = makeEvent({ id: "t", start_time: "2026-12-04T05:00:00.000Z", end_time: "2026-12-04T06:00:00.000Z" });
    expect(formatDayTime(event, "America/Chicago")).toBe("11:00 PM – 12:00 AM");
  });

  it("uses the start and end with their days for a multi-day timed event", () => {
    const event = makeEvent({ id: "t", start_time: "2026-12-03T14:00:00.000Z", end_time: "2026-12-04T15:00:00.000Z" });
    expect(formatDayTime(event, "America/Chicago")).toBe("Thu, Dec 3, 8:00 AM – Fri, Dec 4, 9:00 AM");
  });
});

describe("eventLabelParts", () => {
  it("flags a private event, so its name ends with the private label", () => {
    expect(eventLabelParts(makeEvent({ id: "p", visibility: "private" }))).toMatchObject({ private: true });
  });

  it.each(["shared", "family"] as const)("does not flag a %s event", (visibility) => {
    expect(eventLabelParts(makeEvent({ id: visibility, visibility }))).toMatchObject({ private: false });
  });
});

describe("formatOverlapWhen", () => {
  it("shows the day and the clock range of an overlap inside one day", () => {
    expect(
      formatOverlapWhen(localDateTimeToUtc("2026-12-04", "15:30", "America/Chicago"), localDateTimeToUtc("2026-12-04", "16:00", "America/Chicago"), "America/Chicago"),
    ).toBe("Fri, Dec 4 · 3:30 PM – 4:00 PM");
  });

  it("shows both days when the overlap crosses midnight, in the viewer's zone", () => {
    expect(
      formatOverlapWhen(localDateTimeToUtc("2026-12-04", "23:00", "America/Chicago"), localDateTimeToUtc("2026-12-05", "01:00", "America/Chicago"), "America/Chicago"),
    ).toBe("Fri, Dec 4, 11:00 PM – Sat, Dec 5, 1:00 AM");
  });
});

describe("eventLabelParts for an imported event (T23, #78)", () => {
  it("names the source, so the accessible name ends with it", () => {
    const event = makeEvent({ id: "i", visibility: "family", feedId: "f", feedName: "Example School" });
    expect(eventLabelParts(event)).toMatchObject({ imported: "imported from Example School" });
    expect(CALENDAR_COPY.eventLabel("Open house", "3:00 PM", eventLabelParts(event))).toBe(
      "Open house, 3:00 PM, imported from Example School",
    );
  });

  it("adds nothing for an ordinary event", () => {
    expect(eventLabelParts(makeEvent({ id: "o" })).imported).toBeUndefined();
  });
});
