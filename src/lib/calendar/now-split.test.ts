import { describe, expect, it } from "vitest";
import { makeEvent } from "@/lib/events/fixtures";
import { splitAtNow } from "./now-split";

const NOW = new Date("2026-06-03T15:30:00Z");
const at = (id: string, start: string, end: string) =>
  makeEvent({ id, start_time: `2026-06-03T${start}:00Z`, end_time: `2026-06-03T${end}:00Z` });

const over = at("over", "14:00", "15:00");
const justOver = at("just-over", "15:00", "15:30");
const running = at("running", "15:00", "16:00");
const later = at("later", "18:00", "19:00");
const allDay = makeEvent({
  id: "all-day",
  is_all_day: true,
  start_time: "2026-06-03T00:00:00Z",
  end_time: "2026-06-04T00:00:00Z",
});

describe("splitAtNow", () => {
  it("puts ended events before the line, and running and later ones after it", () => {
    const { past, upcoming } = splitAtNow([over, justOver, running, later], NOW);
    expect(past.map((e) => e.id)).toEqual(["over", "just-over"]);
    expect(upcoming.map((e) => e.id)).toEqual(["running", "later"]);
  });

  it("keeps all-day events apart: they are never over during their day", () => {
    // In UTC-11 the stored end (midnight UTC) comes hours before the local day is over.
    const { allDay: whole, past } = splitAtNow([allDay, over], new Date("2026-06-04T05:00:00Z"));
    expect(whole.map((e) => e.id)).toEqual(["all-day"]);
    expect(past.map((e) => e.id)).toEqual(["over"]);
  });
});
