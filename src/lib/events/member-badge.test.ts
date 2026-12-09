import { describe, expect, it } from "vitest";
import { NEUTRAL_EVENT_COLOR } from "@/lib/colors/palette";
import { HOME_COPY } from "@/lib/copy";
import { makeEvent, ME, SPOUSE } from "./fixtures";
import { eventMemberBadge } from "./member-badge";
import type { AssignableMember } from "./members";

const members: AssignableMember[] = [
  { id: "m-me", user_id: ME, member_name: "Pat", member_type: "adult", calendar_color: "#2563eb" },
  { id: "m-spouse", user_id: SPOUSE, member_name: "Sam", member_type: "adult", calendar_color: "#dc2626" },
  { id: "m-mia", user_id: null, member_name: "Mia", member_type: "child", calendar_color: "#9333ea" },
];

describe("eventMemberBadge", () => {
  it("is the first assigned member, in member order", () => {
    const event = makeEvent({ id: "e", visibility: "family", calendar_type: "family", assignedMemberIds: ["m-mia", "m-spouse"] });
    expect(eventMemberBadge(event, members)).toEqual({ name: "Sam", color: "#dc2626" });
  });

  it("is the creator for a personal event with nobody assigned", () => {
    expect(eventMemberBadge(makeEvent({ id: "e", created_by: SPOUSE }), members)).toEqual({ name: "Sam", color: "#dc2626" });
  });

  it("is Family in gray for an unassigned family event", () => {
    const event = makeEvent({ id: "e", visibility: "family", calendar_type: "family" });
    expect(eventMemberBadge(event, members)).toEqual({ name: HOME_COPY.pulseFamily, color: NEUTRAL_EVENT_COLOR });
  });
});
