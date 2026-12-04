import { describe, expect, it } from "vitest";
import { addDays, newEventDateInDays, parseDateKeyParam, rangeDays, weekDays, weekStart } from "./week";

describe("parseDateKeyParam", () => {
  it("accepts a real yyyy-MM-dd date", () => {
    expect(parseDateKeyParam("2026-12-03")).toBe("2026-12-03");
    expect(parseDateKeyParam("2028-02-29")).toBe("2028-02-29");
  });

  it.each(["2026-02-30", "2027-02-29", "2026-13-01", "2026-12-3", "junk", "", "2026-12-03T00:00"])(
    "rejects %s",
    (value) => {
      expect(parseDateKeyParam(value)).toBeNull();
    },
  );

  it("rejects a repeated or missing value", () => {
    expect(parseDateKeyParam(["2026-12-03", "2026-12-04"])).toBeNull();
    expect(parseDateKeyParam(undefined)).toBeNull();
  });
});

describe("addDays", () => {
  it("moves across month and year boundaries", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
    expect(addDays("2026-12-03", 0)).toBe("2026-12-03");
    expect(addDays("2026-12-03", 29)).toBe("2027-01-01");
  });
});

describe("weekStart and weekDays", () => {
  it("starts on Sunday", () => {
    expect(weekStart("2026-12-03", 0)).toBe("2026-11-29");
    expect(weekStart("2026-11-29", 0)).toBe("2026-11-29");
    expect(weekDays("2026-12-03", 0)).toEqual([
      "2026-11-29",
      "2026-11-30",
      "2026-12-01",
      "2026-12-02",
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
    ]);
  });

  it("starts on Monday", () => {
    expect(weekStart("2026-12-03", 1)).toBe("2026-11-30");
    expect(weekStart("2026-11-29", 1)).toBe("2026-11-23");
    expect(weekDays("2026-12-03", 1)[0]).toBe("2026-11-30");
    expect(weekDays("2026-12-03", 1)[6]).toBe("2026-12-06");
  });

  it("crosses a year boundary", () => {
    const week = weekDays("2026-12-31", 0);
    expect(week[0]).toBe("2026-12-27");
    expect(week[6]).toBe("2027-01-02");
    expect(week).toHaveLength(7);
  });

  it("has 7 distinct consecutive dates in the week of a DST change", () => {
    const week = weekDays("2026-11-01", 0);
    expect(week).toEqual([
      "2026-11-01",
      "2026-11-02",
      "2026-11-03",
      "2026-11-04",
      "2026-11-05",
      "2026-11-06",
      "2026-11-07",
    ]);
    expect(new Set(week).size).toBe(7);
  });
});

describe("rangeDays", () => {
  it("lists count consecutive days from the start", () => {
    expect(rangeDays("2026-12-30", 4)).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
    expect(rangeDays("2026-12-03", 30)).toHaveLength(30);
  });
});

describe("newEventDateInDays", () => {
  const days = weekDays("2026-12-03", 0); // Nov 29 - Dec 5

  it("uses the selected day when it is shown", () => {
    expect(newEventDateInDays({ selected: "2026-12-01", today: "2026-12-03", days })).toBe("2026-12-01");
  });

  it("uses the default (today) when the selection is not shown but today is", () => {
    expect(newEventDateInDays({ selected: "2026-12-20", today: "2026-12-03", days })).toBeUndefined();
    expect(newEventDateInDays({ selected: null, today: "2026-12-03", days })).toBeUndefined();
  });

  it("uses the first shown day when neither is shown", () => {
    expect(newEventDateInDays({ selected: null, today: "2026-12-20", days })).toBe("2026-11-29");
    expect(newEventDateInDays({ selected: "2027-01-01", today: "2026-12-20", days })).toBe("2026-11-29");
  });
});
