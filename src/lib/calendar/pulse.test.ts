import { describe, expect, it } from "vitest";
import { NEUTRAL_EVENT_COLOR } from "@/lib/colors/palette";
import { makeEvent } from "@/lib/events/fixtures";
import { FAMILY_COLUMN_ID, inPulseColumn, pulseColumns } from "./pulse";

const MEMBERS = [
  { id: "alex", name: "Alex", color: "#2563eb" },
  { id: "mia", name: "Mia", color: "#16a34a" },
];

const both = makeEvent({ id: "both", assignedMemberIds: ["alex", "mia"] });
const mia = makeEvent({ id: "mia", assignedMemberIds: ["mia"] });
const everyone = makeEvent({ id: "everyone" });
const cancelled = makeEvent({ id: "off", assignedMemberIds: ["mia"], isCancelled: true });

describe("pulseColumns", () => {
  it("has one column per member in order, then Family for events assigned to no one", () => {
    expect(pulseColumns([both, mia, everyone, cancelled], MEMBERS)).toEqual([
      { id: "alex", name: "Alex", color: "#2563eb", count: 1 },
      { id: "mia", name: "Mia", color: "#16a34a", count: 2 },
      { id: FAMILY_COLUMN_ID, name: "Family", color: NEUTRAL_EVENT_COLOR, count: 1 },
    ]);
  });

  it("keeps every column at 0 on a free day", () => {
    expect(pulseColumns([], MEMBERS).map((c) => c.count)).toEqual([0, 0, 0]);
  });
});

describe("inPulseColumn", () => {
  it("matches a member's events, and events assigned to no one for Family", () => {
    expect([both, mia, everyone].map((e) => inPulseColumn(e, "alex"))).toEqual([true, false, false]);
    expect([both, mia, everyone].map((e) => inPulseColumn(e, FAMILY_COLUMN_ID))).toEqual([false, false, true]);
  });
});
