import { describe, expect, it } from "vitest";
import { rangeDays } from "@/lib/calendar/week";
import { localDateTimeToUtc } from "@/lib/dates/zoned";
import { makeEvent, MEMBERS, SPOUSE } from "@/lib/events/fixtures";
import { expandOccurrences } from "@/lib/events/recurrence";
import type { CalendarEvent } from "@/lib/events/schema";
import { eventPeople, findOverlaps, previewOverlap } from "./overlaps";

const TZ = "America/Chicago";
const WEEK = rangeDays("2026-06-01", 7);

/** A timed event on a local day, with made-up data. Personal and shared by default (the fixture). */
function ev(id: string, from: string, to: string, over: Partial<CalendarEvent> = {}, day = "2026-06-03"): CalendarEvent {
  return makeEvent({
    id,
    start_time: localDateTimeToUtc(day, from, TZ),
    end_time: localDateTimeToUtc(day, to, TZ),
    ...over,
  });
}

const family = { calendar_type: "family", visibility: "family" } as const;

/** An event from a calendar link: stored as a family event created by the adult who subscribed (D-26). */
const imported = { ...family, feedId: "feed-1", feedName: "Example School" } as const;

describe("eventPeople", () => {
  it("is the assigned members of a family event, and nobody when none is assigned", () => {
    expect(eventPeople(ev("a", "10:00", "11:00", { ...family, assignedMemberIds: ["m-kid1"] }), MEMBERS)).toEqual(["m-kid1"]);
    expect(eventPeople(ev("a", "10:00", "11:00", { ...family }), MEMBERS)).toEqual([]);
  });

  it("adds the creator's own member for a personal event, once", () => {
    expect(eventPeople(ev("a", "10:00", "11:00"), MEMBERS)).toEqual(["m-me"]);
    expect(eventPeople(ev("a", "10:00", "11:00", { created_by: SPOUSE }), MEMBERS)).toEqual(["m-spouse"]);
    const both = ev("a", "10:00", "11:00", { assignedMemberIds: ["m-kid1", "m-me"] });
    expect(eventPeople(both, MEMBERS).sort()).toEqual(["m-kid1", "m-me"]);
  });

  it("does not add the creator to a personal event that is assigned to someone else", () => {
    expect(eventPeople(ev("a", "10:00", "11:00", { assignedMemberIds: ["m-kid1"] }), MEMBERS)).toEqual(["m-kid1"]);
  });

  it("gives no creator for a family event, and none when the creator is not a member", () => {
    expect(eventPeople(ev("a", "10:00", "11:00", { ...family, created_by: SPOUSE }), MEMBERS)).toEqual([]);
    expect(eventPeople(ev("a", "10:00", "11:00", { created_by: "user-unknown" }), MEMBERS)).toEqual([]);
  });
});

describe("findOverlaps", () => {
  it("flags two events that overlap in time and share a child, with the overlapping interval", () => {
    const a = ev("a", "10:00", "11:00", { ...family, assignedMemberIds: ["m-kid1"] });
    const b = ev("b", "10:30", "11:30", { ...family, assignedMemberIds: ["m-kid1"] });
    const result = findOverlaps([b, a], MEMBERS, WEEK, TZ);
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      key: "a|b",
      first: { id: "a" },
      second: { id: "b" },
      start: localDateTimeToUtc("2026-06-03", "10:30", TZ),
      end: localDateTimeToUtc("2026-06-03", "11:00", TZ),
      memberIds: ["m-kid1"],
    });
  });

  it("lists the shared people in the order of the members list", () => {
    const a = ev("a", "10:00", "11:00", { ...family, assignedMemberIds: ["m-kid2", "m-kid1"] });
    const b = ev("b", "10:00", "11:00", { ...family, assignedMemberIds: ["m-kid1", "m-kid2", "m-spouse"] });
    expect(findOverlaps([a, b], MEMBERS, WEEK, TZ)[0].memberIds).toEqual(["m-kid1", "m-kid2"]);
  });

  it("does not flag two different children", () => {
    const a = ev("a", "10:00", "11:00", { ...family, assignedMemberIds: ["m-kid1"] });
    const b = ev("b", "10:00", "11:00", { ...family, assignedMemberIds: ["m-kid2"] });
    expect(findOverlaps([a, b], MEMBERS, WEEK, TZ)).toEqual([]);
  });

  it("does not flag two personal events by one adult that are for different children (D-25)", () => {
    const a = ev("a", "10:00", "11:00", { assignedMemberIds: ["m-kid1"] });
    const b = ev("b", "10:30", "11:30", { assignedMemberIds: ["m-kid2"] });
    expect(findOverlaps([a, b], MEMBERS, WEEK, TZ)).toEqual([]);
  });

  it("never flags a family event with no assignee, whatever overlaps it", () => {
    const bare = ev("bare", "10:00", "11:00", { ...family });
    const bare2 = ev("bare2", "10:00", "11:00", { ...family });
    const child = ev("child", "10:00", "11:00", { ...family, assignedMemberIds: ["m-kid1"] });
    const mine = ev("mine", "10:00", "11:00");
    expect(findOverlaps([bare, bare2, child, mine], MEMBERS, WEEK, TZ)).toEqual([]);
  });

  it("never flags an imported event with nobody assigned, not even for the adult who subscribed (D-25)", () => {
    const school = ev("school", "10:00", "11:00", { ...imported });
    const school2 = ev("school2", "10:00", "11:00", { ...imported });
    const child = ev("child", "10:00", "11:00", { ...family, assignedMemberIds: ["m-kid1"] });
    const mine = ev("mine", "10:00", "11:00");
    expect(findOverlaps([school, school2, child, mine], MEMBERS, WEEK, TZ)).toEqual([]);
  });

  it("flags an imported event assigned to a child against that child's other event, for the child only", () => {
    const school = ev("school", "10:00", "11:00", { ...imported, assignedMemberIds: ["m-kid1"] });
    const practice = ev("practice", "10:00", "11:00", { ...family, assignedMemberIds: ["m-kid1"] });
    const mine = ev("mine", "10:00", "11:00");
    const result = findOverlaps([school, practice, mine], MEMBERS, WEEK, TZ);
    expect(result.map((o) => [o.key, o.memberIds])).toEqual([["practice|school", ["m-kid1"]]]);
  });

  it("counts an unassigned personal event as its creator's", () => {
    const a = ev("a", "10:00", "11:00");
    const b = ev("b", "10:30", "11:30");
    const result = findOverlaps([a, b], MEMBERS, WEEK, TZ);
    expect(result.map((o) => [o.key, o.memberIds])).toEqual([["a|b", ["m-me"]]]);
  });

  it("does not flag my unassigned personal event against the spouse's unassigned shared one", () => {
    const mine = ev("mine", "10:00", "11:00");
    const theirs = ev("theirs", "10:00", "11:00", { created_by: SPOUSE, visibility: "shared" });
    expect(findOverlaps([mine, theirs], MEMBERS, WEEK, TZ)).toEqual([]);
  });

  it("flags my personal event against a family event assigned to me", () => {
    const mine = ev("mine", "10:00", "11:00");
    const assigned = ev("assigned", "10:30", "11:00", { ...family, assignedMemberIds: ["m-me"] });
    expect(findOverlaps([mine, assigned], MEMBERS, WEEK, TZ)).toHaveLength(1);
  });

  it("does not flag back-to-back events, and flags one minute of overlap", () => {
    const a = ev("a", "10:00", "11:00");
    expect(findOverlaps([a, ev("b", "11:00", "12:00")], MEMBERS, WEEK, TZ)).toEqual([]);
    expect(findOverlaps([a, ev("c", "10:59", "12:00")], MEMBERS, WEEK, TZ)).toHaveLength(1);
  });

  it("flags an event that contains another", () => {
    const outer = ev("outer", "09:00", "17:00");
    const inner = ev("inner", "12:00", "12:30");
    const [overlap] = findOverlaps([inner, outer], MEMBERS, WEEK, TZ);
    expect(overlap).toMatchObject({ key: "inner|outer", first: { id: "outer" }, second: { id: "inner" } });
    expect(overlap.start).toBe(inner.start_time);
    expect(overlap.end).toBe(inner.end_time);
  });

  it("skips cancelled occurrences and all-day events", () => {
    const a = ev("a", "10:00", "11:00");
    const cancelled = ev("c", "10:00", "11:00", { isCancelled: true });
    const allDay = makeEvent({
      id: "d",
      is_all_day: true,
      start_time: "2026-06-03T00:00:00.000Z",
      end_time: "2026-06-04T00:00:00.000Z",
    });
    expect(findOverlaps([a, cancelled, allDay], MEMBERS, WEEK, TZ)).toEqual([]);
  });

  it("flags each date on which two weekly series overlap", () => {
    const master = (id: string, from: string, to: string) =>
      ev(id, from, to, { ...family, assignedMemberIds: ["m-kid1"], repeat: { rule: "weekly", until: null, timeZone: TZ } }, "2026-05-27");
    const range = { start: new Date("2026-06-01T05:00:00Z"), end: new Date("2026-06-15T05:00:00Z") };
    const events = expandOccurrences(
      { singles: [], masters: [master("swim", "16:00", "17:00"), master("art", "16:30", "17:30")], overrides: [] },
      range,
    );
    const days = rangeDays("2026-06-01", 14);
    const result = findOverlaps(events, MEMBERS, days, TZ);
    expect(result.map((o) => o.key)).toEqual(["art:2026-06-03|swim:2026-06-03", "art:2026-06-10|swim:2026-06-10"]);
  });

  it("drops a pair outside the shown days and keeps one that crosses midnight into the first shown day", () => {
    const outside = [ev("a", "10:00", "11:00", {}, "2026-06-20"), ev("b", "10:30", "11:30", {}, "2026-06-20")];
    expect(findOverlaps(outside, MEMBERS, WEEK, TZ)).toEqual([]);

    const late = makeEvent({
      id: "late",
      start_time: localDateTimeToUtc("2026-05-31", "23:00", TZ),
      end_time: localDateTimeToUtc("2026-06-01", "02:00", TZ),
    });
    const later = makeEvent({
      id: "later",
      start_time: localDateTimeToUtc("2026-06-01", "00:30", TZ),
      end_time: localDateTimeToUtc("2026-06-01", "01:00", TZ),
    });
    expect(findOverlaps([late, later], MEMBERS, WEEK, TZ)).toHaveLength(1);
    // The same pair ends before the first shown day starts.
    expect(findOverlaps([late, later], MEMBERS, rangeDays("2026-06-02", 7), TZ)).toEqual([]);
  });

  it("returns an empty list for no days, and sorts by overlap start then key", () => {
    const a = ev("a", "10:00", "11:00");
    const b = ev("b", "10:00", "11:00");
    expect(findOverlaps([a, b], MEMBERS, [], TZ)).toEqual([]);
    const late1 = ev("c", "15:00", "16:00");
    const late2 = ev("d", "15:00", "16:00");
    expect(findOverlaps([late2, late1, b, a], MEMBERS, WEEK, TZ).map((o) => o.key)).toEqual(["a|b", "c|d"]);
  });

  it("finds each pair among three overlapping events once", () => {
    const events = [ev("a", "10:00", "12:00"), ev("b", "10:30", "11:30"), ev("c", "11:00", "13:00")];
    expect(findOverlaps(events, MEMBERS, WEEK, TZ).map((o) => o.key)).toEqual(["a|b", "a|c", "b|c"]);
  });
});

describe("previewOverlap", () => {
  // Two clashes on one day: 10:30 to 11:00, then 15:30 to 16:00 (Chicago).
  const [morning, afternoon] = findOverlaps(
    [ev("a", "10:00", "11:00"), ev("b", "10:30", "11:30"), ev("c", "15:00", "16:00"), ev("d", "15:30", "16:30")],
    MEMBERS,
    WEEK,
    TZ,
  );
  const at = (time: string) => new Date(localDateTimeToUtc("2026-06-03", time, TZ));

  it("is the first overlap when none has ended", () => {
    expect(previewOverlap([morning, afternoon], at("08:00"))).toBe(morning);
  });

  it("skips an ended one for the next", () => {
    expect(previewOverlap([morning, afternoon], at("12:00"))).toBe(afternoon);
  });

  it("counts one still running as not ended, and one ending exactly now as ended", () => {
    expect(previewOverlap([morning, afternoon], at("10:45"))).toBe(morning);
    expect(previewOverlap([morning, afternoon], at("11:00"))).toBe(afternoon);
  });

  it("is the first when all have ended", () => {
    expect(previewOverlap([morning, afternoon], at("23:00"))).toBe(morning);
  });

  it("is nothing for an empty list", () => {
    expect(previewOverlap([], at("08:00"))).toBeUndefined();
  });
});
