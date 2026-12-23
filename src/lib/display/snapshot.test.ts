import { describe, expect, it } from "vitest";
import { eventDays } from "@/lib/dates/ranges";
import { DISPLAY_CREATOR, toDisplayData, toFilterMembers } from "./snapshot";
import { displayWindow } from "./window";

const TZ = "America/Chicago";
const RANGE = displayWindow(new Date("2026-12-21T20:00:00Z"), TZ);

const ALEX = "00000000-0000-4000-8000-0000000000b1";
const MIA = "00000000-0000-4000-8000-0000000000c1";
const MEMBERS = [
  { id: ALEX, name: "Alex", color: "#2563eb", kind: "adult" },
  { id: MIA, name: "Mia", color: "#16a34a", kind: "child" },
];

function row(n: number, over: Record<string, unknown> = {}) {
  return {
    id: `00000000-0000-4000-8000-00000000000${n}`,
    title: `Event ${n}`,
    start_time: "2026-12-22T23:00:00+00:00",
    end_time: "2026-12-23T00:00:00+00:00",
    is_all_day: false,
    repeat_rule: null,
    repeat_until: null,
    repeat_time_zone: null,
    series_id: null,
    occurrence_date: null,
    is_cancelled: false,
    ...over,
  };
}

const weekly = (n: number, over: Record<string, unknown> = {}) =>
  row(n, {
    title: "Swim",
    start_time: "2026-12-07T23:00:00+00:00",
    end_time: "2026-12-08T00:00:00+00:00",
    repeat_rule: "weekly",
    repeat_time_zone: TZ,
    ...over,
  });

function data(events: unknown[], assignments: unknown[] = []) {
  return toDisplayData({ members: MEMBERS, events, assignments }, RANGE);
}

describe("toDisplayData", () => {
  it("keeps the members and maps assignments to their events", () => {
    const { members, events } = data([row(1), row(2)], [{ event_id: row(1).id, member_id: MIA }]);
    expect(members).toEqual(MEMBERS);
    expect(events.map((e) => [e.title, e.assignedMemberIds])).toEqual([
      ["Event 1", [MIA]],
      ["Event 2", []],
    ]);
  });

  it("expands a weekly series to every date in the window, with its assignments", () => {
    const { events } = data([weekly(1)], [{ event_id: weekly(1).id, member_id: MIA }]);
    expect(events.map((e) => [e.occurrenceDate, e.assignedMemberIds])).toEqual([
      ["2026-12-21", [MIA]],
      ["2026-12-28", [MIA]],
    ]);
  });

  it("puts a moved date in place of the original, and marks a cancelled one", () => {
    const { events } = data([
      weekly(1),
      row(2, {
        title: "Swim moved",
        series_id: weekly(1).id,
        occurrence_date: "2026-12-21",
        start_time: "2026-12-23T15:00:00+00:00",
        end_time: "2026-12-23T16:00:00+00:00",
      }),
      row(3, {
        title: "Swim",
        series_id: weekly(1).id,
        occurrence_date: "2026-12-28",
        start_time: "2026-12-28T23:00:00+00:00",
        end_time: "2026-12-29T00:00:00+00:00",
        is_cancelled: true,
      }),
    ]);
    expect(events.map((e) => [e.title, e.isCancelled, e.repeat?.rule])).toEqual([
      ["Swim moved", false, "weekly"],
      ["Swim", true, "weekly"],
    ]);
  });

  it("gives a date moved in from an ended series its repeat, and generates nothing else", () => {
    const { events } = data([
      weekly(1, {
        start_time: "2026-09-07T22:00:00+00:00",
        end_time: "2026-09-07T23:00:00+00:00",
        repeat_until: "2026-09-21",
      }),
      row(2, { title: "Makeup", series_id: weekly(1).id, occurrence_date: "2026-09-14" }),
    ]);
    expect(events.map((e) => [e.title, e.repeat?.until])).toEqual([["Makeup", "2026-09-21"]]);
  });

  it.each(["Pacific/Pago_Pago", "Pacific/Kiritimati"])("keeps an all-day event on its date in %s", (timeZone) => {
    const range = displayWindow(new Date("2026-12-21T12:00:00Z"), timeZone);
    const { events } = toDisplayData(
      {
        members: [],
        assignments: [],
        events: [
          row(1, { is_all_day: true, start_time: "2026-12-24T00:00:00+00:00", end_time: "2026-12-25T00:00:00+00:00" }),
        ],
      },
      range,
    );
    expect(eventDays(events[0], timeZone)).toEqual(["2026-12-24"]);
  });

  it("marks every event Family and carries no notes, place, creator or family id", () => {
    for (const event of data([row(1), weekly(2)]).events) {
      expect(event).toMatchObject({
        visibility: "family",
        calendar_type: "family",
        description: null,
        location: null,
        created_by: DISPLAY_CREATOR,
        family_id: DISPLAY_CREATOR,
      });
    }
  });

  it("drops fields it does not know", () => {
    const result = toDisplayData(
      {
        family_name: "SECRET family",
        members: [{ ...MEMBERS[0], email: "SECRET@example.test" }],
        events: [row(1, { description: "SECRET note", location: "SECRET place", created_by: "SECRET" })],
        assignments: [],
      },
      RANGE,
    );
    expect(JSON.stringify(result)).not.toContain("SECRET");
  });

  it.each([
    ["not an object", "x"],
    ["no events", { members: [], assignments: [] }],
    ["an unknown repeat rule", { members: [], assignments: [], events: [weekly(1, { repeat_rule: "daily" })] }],
    ["a bad time", { members: [], assignments: [], events: [row(1, { start_time: "soon" })] }],
  ])("throws on a payload with %s", (_name, payload) => {
    expect(() => toDisplayData(payload, RANGE)).toThrow();
  });
});

describe("toFilterMembers", () => {
  it("gives the event rows each member's id and color, and no login", () => {
    expect(toFilterMembers([{ id: MIA, name: "Mia", color: "#16a34a", kind: "child" }])).toEqual([
      { id: MIA, user_id: null, calendar_color: "#16a34a" },
    ]);
  });
});
