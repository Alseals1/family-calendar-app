import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { EVENT_COPY, HOME_COPY, REPEAT_COPY, VISIBILITY_LABELS } from "@/lib/copy";
import { localDateTimeToUtc } from "@/lib/dates/zoned";
import { makeEvent, ME, SPOUSE } from "@/lib/events/fixtures";
import type { AssignableMember } from "@/lib/events/members";
import type { CalendarEvent } from "@/lib/events/schema";
import { TimetableRow } from "./timetable-row";

const CHICAGO = "America/Chicago";
const DAY = "2026-12-09";

const members: AssignableMember[] = [
  { id: "m-me", user_id: ME, member_name: "Pat", member_type: "adult", calendar_color: "#2563eb" },
  { id: "m-spouse", user_id: SPOUSE, member_name: "Sam", member_type: "adult", calendar_color: "#dc2626" },
  { id: "m-mia", user_id: null, member_name: "Mia", member_type: "child", calendar_color: "#9333ea" },
];

function make(over: Partial<CalendarEvent> = {}): CalendarEvent {
  return makeEvent({
    id: "e",
    title: "Dentist",
    start_time: localDateTimeToUtc(DAY, "09:00", CHICAGO),
    end_time: localDateTimeToUtc(DAY, "10:30", CHICAGO),
    ...over,
  });
}

function show(event: CalendarEvent, emphasis: "none" | "selected" | "muted" = "none") {
  const onOpen = vi.fn();
  render(
    <ul>
      <li>
        <TimetableRow event={event} day={DAY} timeZone={CHICAGO} members={members} emphasis={emphasis} onOpen={onOpen} />
      </li>
    </ul>,
  );
  return { onOpen, card: screen.getByRole("button") };
}

describe("TimetableRow", () => {
  it("shows the start time over the duration in the time column, hidden from the accessibility tree", () => {
    show(make());
    const start = screen.getByText("9:00 AM");
    expect(start.closest("[aria-hidden='true']")).not.toBeNull();
    expect(screen.getByText("1h 30m")).toBeInTheDocument();
  });

  it("shows All day and no duration for an all-day event", () => {
    show(make({ is_all_day: true, start_time: "2026-12-09T00:00:00.000Z", end_time: "2026-12-10T00:00:00.000Z" }));
    expect(screen.getByText(EVENT_COPY.allDay)).toBeInTheDocument();
  });

  it("has a name badge: the first assigned member", () => {
    const { card } = show(make({ visibility: "family", calendar_type: "family", assignedMemberIds: ["m-mia"] }));
    expect(within(card).getByText("Mia")).toBeInTheDocument();
  });

  it("has Family as the badge of an unassigned family event", () => {
    const { card } = show(make({ visibility: "family", calendar_type: "family" }));
    expect(within(card).getByText(HOME_COPY.pulseFamily)).toBeInTheDocument();
  });

  it.each(["private", "shared", "family"] as const)("shows the exact %s label in the visibility line", (visibility) => {
    const { card } = show(make({ visibility, calendar_type: visibility === "family" ? "family" : "personal" }));
    expect(within(card).getByText(VISIBILITY_LABELS[visibility])).toBeInTheDocument();
  });

  it("draws the hatch and marks the visibility only for the viewer's own private event", () => {
    const own = show(make({ visibility: "private" }));
    expect(own.card).toHaveAttribute("data-visibility", "private");
    expect(own.card.className).toContain("bg-hatch");
  });

  it("draws no hatch for a shared event", () => {
    const { card } = show(make({ visibility: "shared" }));
    expect(card).not.toHaveAttribute("data-visibility");
    expect(card.className).not.toContain("bg-hatch");
  });

  it("names the card by its title first, then the visible badge and visibility label in order, then the time", () => {
    const { card } = show(make({ visibility: "shared" }));
    expect(card.getAttribute("aria-label")).toBe(`Dentist, Pat, ${VISIBILITY_LABELS.shared}, 9:00 AM – 10:30 AM`);
  });

  it("names a private card with the private label once", () => {
    const { card } = show(make({ visibility: "private" }));
    const name = card.getAttribute("aria-label") ?? "";
    expect(name.split(VISIBILITY_LABELS.private)).toHaveLength(2);
    expect(name).toMatch(/^Dentist, Pat, /);
  });

  it("marks a selected row: a 6 px bar and data-emphasis", () => {
    const { card } = show(make(), "selected");
    expect(card).toHaveAttribute("data-emphasis", "selected");
    expect(card.className).toContain("border-l-6");
  });

  it("mutes a row with ink and the page color, never opacity", () => {
    const { card } = show(make(), "muted");
    expect(card).toHaveAttribute("data-emphasis", "muted");
    expect(card.className).toContain("bg-background");
    expect(card.className).toContain("text-muted-foreground");
    expect(card.className).not.toMatch(/opacity/);
  });

  it("gives a muted row the hover tint, since it still opens the event", () => {
    const { card } = show(make(), "muted");
    expect(card.className).toContain("hover:bg-accent");
  });

  it("keeps the hatch on the viewer's own private row when muted", () => {
    const { card } = show(make({ visibility: "private" }), "muted");
    expect(card.className).toContain("bg-hatch");
  });

  it("has no emphasis mark when nothing is selected", () => {
    const { card } = show(make(), "none");
    expect(card).toHaveAttribute("data-emphasis", "none");
  });

  it("keeps the cancelled word and the struck title", () => {
    const { card } = show(make({ isCancelled: true }));
    expect(within(card).getByText(REPEAT_COPY.cancelled)).toBeInTheDocument();
    expect(within(card).getByText("Dentist")).toHaveClass("line-through");
    expect(card.getAttribute("aria-label")).toMatch(/^Cancelled Dentist,/);
  });

  it("keeps the repeat icon and the repeats part of the name", () => {
    const { card } = show(make({ repeat: { rule: "weekly", until: null, timeZone: CHICAGO } }));
    expect(card.querySelector("svg.lucide-repeat")).not.toBeNull();
    expect(card.getAttribute("aria-label")).toContain(REPEAT_COPY.repeatsLabel.weekly);
  });

  it("opens the event on press", () => {
    const { onOpen, card } = show(make());
    fireEvent.click(card);
    expect(onOpen).toHaveBeenCalledWith("e");
  });
});
