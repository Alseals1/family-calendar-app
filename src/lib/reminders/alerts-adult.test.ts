import { describe, expect, it } from "vitest";
import { makeEvent, ME, MEMBERS, SPOUSE } from "@/lib/events/fixtures";
import type { CalendarEvent } from "@/lib/events/schema";
import { alertsAdult } from "./alerts-adult";

// The same cases as "Whose event it is" in supabase/tests/22_reminders_due.test.sql: A is ME, B is
// SPOUSE. Private events are left to RLS there and here, so only the "whose" rule is tested.

const family = { calendar_type: "family", visibility: "family" } as const;

const CASES: { title: string; event: Partial<CalendarEvent>; a: boolean; b: boolean }[] = [
  { title: "A shared", event: {}, a: true, b: false },
  { title: "A shared for A", event: { assignedMemberIds: ["m-me"] }, a: true, b: false },
  { title: "A shared for B", event: { assignedMemberIds: ["m-spouse"] }, a: false, b: true },
  { title: "A shared for kid", event: { assignedMemberIds: ["m-kid1"] }, a: true, b: true },
  { title: "A shared for A and B", event: { assignedMemberIds: ["m-me", "m-spouse"] }, a: true, b: true },
  { title: "A shared for B and kid", event: { assignedMemberIds: ["m-spouse", "m-kid1"] }, a: true, b: true },
  { title: "Family", event: { ...family }, a: true, b: true },
  { title: "Family for B", event: { ...family, assignedMemberIds: ["m-spouse"] }, a: false, b: true },
  { title: "Family for kid", event: { ...family, assignedMemberIds: ["m-kid2"] }, a: true, b: true },
  { title: "B shared", event: { created_by: SPOUSE }, a: false, b: true },
];

describe("alertsAdult", () => {
  it.each(CASES)("$title: A $a, B $b", ({ title, event, a, b }) => {
    const made = makeEvent({ id: title, created_by: ME, ...event });
    expect(alertsAdult(made, MEMBERS, "m-me")).toBe(a);
    expect(alertsAdult(made, MEMBERS, "m-spouse")).toBe(b);
  });

  it("does not alert for a personal event whose creator is not in the family", () => {
    expect(alertsAdult(makeEvent({ id: "x", created_by: "user-unknown" }), MEMBERS, "m-me")).toBe(false);
  });
});
