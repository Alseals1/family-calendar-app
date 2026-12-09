import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { REPEAT_COPY } from "@/lib/copy";
import { makeEvent, MEMBERS } from "@/lib/events/fixtures";
import type { CalendarEvent } from "@/lib/events/schema";
import { EventChip } from "./event-chip";
import { EventList } from "./event-list";
import { WeekTimeGrid } from "./week-time-grid";

// T21 (#76): the repeat marker and the cancelled occurrence in rows, chips and week blocks
// (spec criteria 6 and 7). Made-up events.

const WEEK = ["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"];
const repeat = { rule: "weekly" as const, until: null, timeZone: "UTC" };

function occurrence(over: Partial<CalendarEvent> = {}): CalendarEvent {
  return makeEvent({
    id: "series",
    key: "series:2026-12-08",
    title: "Practice",
    start_time: "2026-12-08T17:00:00.000Z",
    end_time: "2026-12-08T18:00:00.000Z",
    seriesId: "series",
    occurrenceDate: "2026-12-08",
    repeat,
    assignedMemberIds: ["m-kid1"],
    ...over,
  });
}

const segment = (event: CalendarEvent) => ({ event, startCol: 2, span: 1, lane: 0, continuesBefore: false, continuesAfter: false });

describe("rows", () => {
  it("shows the repeat marker and names the repeat", () => {
    const { container } = render(<EventList events={[occurrence()]} members={MEMBERS} timeZone="UTC" onOpenEvent={vi.fn()} />);
    const row = screen.getByRole("button", { name: /^Practice, .*repeats weekly$/ });
    expect(row.querySelector("svg.lucide-repeat")).not.toBeNull();
    expect(row.querySelector("svg.lucide-repeat")).toHaveAttribute("aria-hidden", "true");
    expect(container.textContent).not.toContain(REPEAT_COPY.cancelled);
  });

  it("shows a cancelled occurrence with the word Cancelled, a struck title and the member bar", () => {
    render(<EventList events={[occurrence({ isCancelled: true })]} members={MEMBERS} timeZone="UTC" onOpenEvent={vi.fn()} />);
    const row = screen.getByRole("button", { name: /^Cancelled Practice, / });
    expect(row).toHaveTextContent(`${REPEAT_COPY.cancelled} Practice`);
    expect(screen.getByText("Practice", { exact: true })).toHaveClass("line-through");
    expect(row).toHaveClass("border-l-4");
    expect(row.style.borderLeftColor).not.toBe("");
  });

  it("opens the occurrence by its key", () => {
    const onOpenEvent = vi.fn();
    render(<EventList events={[occurrence()]} members={MEMBERS} timeZone="UTC" onOpenEvent={onOpenEvent} />);
    fireEvent.click(screen.getByRole("button", { name: /^Practice/ }));
    expect(onOpenEvent).toHaveBeenCalledWith("series:2026-12-08");
  });
});

describe("month and all-day chips", () => {
  it("carry the repeat in their name but draw no icon (no room in a text-xs chip)", () => {
    render(
      <EventChip segment={segment(occurrence())} firstDate="2026-12-08" lastDate="2026-12-08" members={MEMBERS} timeZone="UTC" onOpen={vi.fn()} />,
    );
    const chip = screen.getByRole("button", { name: /repeats weekly$/ });
    expect(chip.querySelector("svg")).toBeNull();
  });

  it("draw a cancelled occurrence without the member fill: sunken, dashed edge, dot, word and strike", () => {
    render(
      <EventChip
        segment={segment(occurrence({ isCancelled: true }))}
        firstDate="2026-12-08"
        lastDate="2026-12-08"
        members={MEMBERS}
        timeZone="UTC"
        onOpen={vi.fn()}
      />,
    );
    const chip = screen.getByRole("button", { name: /^Cancelled Practice, / });
    expect(chip).toHaveClass("bg-sunken", "border-dashed", "text-muted-foreground");
    expect(chip.style.backgroundColor).toBe("");
    expect(chip).toHaveTextContent(`${REPEAT_COPY.cancelled} Practice`);
    expect(screen.getByText("Practice", { exact: true })).toHaveClass("line-through");
    expect(chip.querySelector("span.rounded-full")).not.toBeNull();
  });
});

describe("week time-grid blocks", () => {
  it("show the repeat marker and a cancelled block in the sunken, dashed style", () => {
    render(
      <WeekTimeGrid
        week={WEEK}
        events={[occurrence(), occurrence({ key: "series:x", id: "other", title: "Swim", isCancelled: true, start_time: "2026-12-09T17:00:00.000Z", end_time: "2026-12-09T18:00:00.000Z" })]}
        members={MEMBERS}
        timeZone="UTC"
        onOpenEvent={vi.fn()}
      />,
    );
    const live = screen.getByRole("button", { name: /^Practice, .*repeats weekly$/ });
    expect(live.querySelector("svg.lucide-repeat")).not.toBeNull();
    const cancelled = screen.getByRole("button", { name: /^Cancelled Swim, / });
    expect(cancelled).toHaveClass("bg-sunken", "border-dashed");
  });
});
