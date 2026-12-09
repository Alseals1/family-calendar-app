import { describe, expect, it } from "vitest";
import { NEUTRAL_EVENT_COLOR } from "@/lib/colors/palette";
import { HOME_COPY } from "@/lib/copy";
import { toAllDayRange } from "@/lib/dates/all-day";
import { localDateTimeToUtc } from "@/lib/dates/zoned";
import { makeEvent, ME, SPOUSE } from "@/lib/events/fixtures";
import type { AssignableMember } from "@/lib/events/members";
import type { CalendarEvent } from "@/lib/events/schema";
import { FAMILY_PULSE_KEY, involves, pulseColumns } from "./pulse";

const CHICAGO = "America/Chicago";
const TODAY = "2026-12-09";
const TOMORROW = "2026-12-10";

// Made-up members, adults first, as `listAssignableMembers` returns them.
const members: AssignableMember[] = [
  { id: "m-me", user_id: ME, member_name: "Pat", member_type: "adult", calendar_color: "#2563eb" },
  { id: "m-spouse", user_id: SPOUSE, member_name: "Sam", member_type: "adult", calendar_color: "#dc2626" },
  { id: "m-mia", user_id: null, member_name: "Mia", member_type: "child", calendar_color: "#9333ea" },
  { id: "m-leo", user_id: null, member_name: "Leo", member_type: "child", calendar_color: "#ea580c" },
];

function onDay(id: string, date: string, over: Partial<CalendarEvent> = {}): CalendarEvent {
  return makeEvent({
    id,
    start_time: localDateTimeToUtc(date, "09:00", CHICAGO),
    end_time: localDateTimeToUtc(date, "10:00", CHICAGO),
    ...over,
  });
}

const counts = (events: CalendarEvent[]) =>
  Object.fromEntries(pulseColumns(events, members, ME, TODAY, CHICAGO).map((c) => [c.key, c.count]));

describe("pulseColumns", () => {
  it("lists the members in order, then Family in the neutral gray", () => {
    const columns = pulseColumns([], members, ME, TODAY, CHICAGO);
    expect(columns.map((c) => c.name)).toEqual(["Pat", "Sam", "Mia", "Leo", HOME_COPY.pulseFamily]);
    expect(columns.map((c) => c.key)).toEqual(["m-me", "m-spouse", "m-mia", "m-leo", FAMILY_PULSE_KEY]);
    expect(columns.map((c) => c.color)).toEqual(["#2563eb", "#dc2626", "#9333ea", "#ea580c", NEUTRAL_EVENT_COLOR]);
    expect(columns.every((c) => c.count === 0)).toBe(true);
  });

  it("marks only the viewer's own column as You", () => {
    const columns = pulseColumns([], members, ME, TODAY, CHICAGO);
    expect(columns.filter((c) => c.isYou).map((c) => c.key)).toEqual(["m-me"]);
  });

  it("counts an event for the member it is assigned to", () => {
    const event = onDay("a", TODAY, { visibility: "family", calendar_type: "family", assignedMemberIds: ["m-mia"] });
    expect(counts([event])).toEqual({ "m-me": 0, "m-spouse": 0, "m-mia": 1, "m-leo": 0, family: 0 });
  });

  it("counts a personal event for the adult who created it", () => {
    expect(counts([onDay("a", TODAY, { visibility: "shared" }), onDay("b", TODAY, { created_by: SPOUSE })])).toMatchObject({
      "m-me": 1,
      "m-spouse": 1,
    });
  });

  it("counts an unassigned family event under Family only", () => {
    const event = onDay("a", TODAY, { visibility: "family", calendar_type: "family" });
    expect(counts([event])).toEqual({ "m-me": 0, "m-spouse": 0, "m-mia": 0, "m-leo": 0, family: 1 });
  });

  it("counts an event assigned to two members for both", () => {
    const event = onDay("a", TODAY, {
      visibility: "family",
      calendar_type: "family",
      assignedMemberIds: ["m-mia", "m-leo"],
    });
    expect(counts([event])).toMatchObject({ "m-mia": 1, "m-leo": 1, family: 0 });
  });

  it("does not count a cancelled occurrence or an event on another day", () => {
    const cancelled = onDay("a", TODAY, { isCancelled: true, assignedMemberIds: ["m-mia"] });
    const tomorrow = onDay("b", TOMORROW, { assignedMemberIds: ["m-mia"] });
    expect(counts([cancelled, tomorrow])).toMatchObject({ "m-me": 0, "m-mia": 0 });
  });

  it("counts an all-day event on its day and a multi-day event on each day it covers", () => {
    const { startTime, endTime } = toAllDayRange("2026-12-08", TODAY);
    const multi = makeEvent({ id: "a", is_all_day: true, start_time: startTime, end_time: endTime, assignedMemberIds: ["m-leo"] });
    expect(counts([multi])["m-leo"]).toBe(1);
  });

  it("never counts another adult's private event, assigned to a child or not, even if the server sent it", () => {
    const toChild = onDay("a", TODAY, { created_by: SPOUSE, visibility: "private", assignedMemberIds: ["m-mia"] });
    const unassigned = onDay("b", TODAY, { created_by: SPOUSE, visibility: "private" });
    const toBoth = onDay("c", TODAY, { created_by: SPOUSE, visibility: "private", assignedMemberIds: ["m-me", "m-leo"] });
    expect(counts([toChild, unassigned, toBoth])).toEqual({ "m-me": 0, "m-spouse": 0, "m-mia": 0, "m-leo": 0, family: 0 });
  });

  it("does count the viewer's own private event", () => {
    expect(counts([onDay("a", TODAY, { visibility: "private" })])["m-me"]).toBe(1);
  });
});

describe("involves", () => {
  const family = onDay("f", TODAY, { visibility: "family", calendar_type: "family" });
  const mia = onDay("m", TODAY, { visibility: "family", calendar_type: "family", assignedMemberIds: ["m-mia"] });
  const mine = onDay("p", TODAY, { visibility: "shared" });

  it("matches a member by assignment", () => {
    expect(involves(mia, "m-mia", members)).toBe(true);
    expect(involves(mia, "m-leo", members)).toBe(false);
  });

  it("matches an adult by a personal event they created", () => {
    expect(involves(mine, "m-me", members)).toBe(true);
    expect(involves(mine, "m-spouse", members)).toBe(false);
  });

  it("matches Family for an unassigned family event only", () => {
    expect(involves(family, FAMILY_PULSE_KEY, members)).toBe(true);
    expect(involves(mia, FAMILY_PULSE_KEY, members)).toBe(false);
    expect(involves(mine, FAMILY_PULSE_KEY, members)).toBe(false);
  });
});
