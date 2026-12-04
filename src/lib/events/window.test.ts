import { describe, expect, it } from "vitest";
import { agendaLoadRange, homeLoadRange, monthLoadRange, weekLoadRange } from "./window";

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

describe("weekLoadRange", () => {
  const now = new Date("2026-12-04T01:51:00Z");

  it("loads the week's UTC dates padded by a day on each side", () => {
    const { start, end } = weekLoadRange("2026-12-03", 0, now);
    expect(start.toISOString()).toBe("2026-11-28T00:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-07T00:00:00.000Z");
  });

  it("follows the week start", () => {
    const { start, end } = weekLoadRange("2026-12-03", 1, now);
    expect(start.toISOString()).toBe("2026-11-29T00:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-08T00:00:00.000Z");
  });

  it("crosses a year", () => {
    const { start, end } = weekLoadRange("2026-12-31", 0, now);
    expect(start.toISOString()).toBe("2026-12-26T00:00:00.000Z");
    expect(end.toISOString()).toBe("2027-01-04T00:00:00.000Z");
  });

  it("with no date covers the week of every local today (UTC today -1 to +1 days)", () => {
    // Saturday 20:00 UTC: a viewer far east is already on Sunday, in the next week.
    const saturday = weekLoadRange(null, 0, new Date("2026-12-05T20:00:00Z"));
    expect(saturday.start.toISOString()).toBe("2026-11-28T00:00:00.000Z");
    expect(saturday.end.toISOString()).toBe("2026-12-14T00:00:00.000Z");
    const midweek = weekLoadRange(null, 0, now);
    expect(midweek.start.toISOString()).toBe("2026-11-28T00:00:00.000Z");
    expect(midweek.end.toISOString()).toBe("2026-12-07T00:00:00.000Z");
  });
});

describe("agendaLoadRange", () => {
  const now = new Date("2026-12-04T01:51:00Z");

  it("loads 30 days from the date, padded by a day on each side", () => {
    const { start, end } = agendaLoadRange("2026-12-03", now);
    expect(start.toISOString()).toBe("2026-12-02T00:00:00.000Z");
    expect(end.toISOString()).toBe("2027-01-03T00:00:00.000Z");
  });

  it("with no date covers every local today (UTC today -1 to +1 days)", () => {
    const { start, end } = agendaLoadRange(null, now);
    expect(start.toISOString()).toBe("2026-12-02T00:00:00.000Z");
    expect(end.toISOString()).toBe("2027-01-05T00:00:00.000Z");
  });
});

describe("homeLoadRange", () => {
  it("covers every local today and the 7 days after it (UTC today -2 to +10 days)", () => {
    const { start, end } = homeLoadRange(new Date("2026-12-04T01:51:00Z"));
    expect(start.toISOString()).toBe("2026-12-02T00:00:00.000Z");
    expect(end.toISOString()).toBe("2026-12-14T00:00:00.000Z");
  });
});
