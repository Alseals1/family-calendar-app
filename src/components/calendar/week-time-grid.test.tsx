import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { VISIBILITY_LABELS } from "@/lib/copy";
import { makeEvent, MEMBERS } from "@/lib/events/fixtures";
import { WeekTimeGrid } from "./week-time-grid";

const WEEK = ["2026-12-06", "2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12"];

function block(visibility: "private" | "shared" | "family") {
  const event = makeEvent({
    id: visibility,
    title: "Dentist",
    visibility,
    start_time: "2026-12-08T15:00:00.000Z",
    end_time: "2026-12-08T16:00:00.000Z",
  });
  render(<WeekTimeGrid week={WEEK} events={[event]} members={MEMBERS} timeZone="UTC" onOpenEvent={vi.fn()} />);
  return screen.getByRole("button", { name: /^Dentist,/ });
}

describe("a week time-grid block", () => {
  it("shows a lock on the viewer's private block and ends its name with the label", () => {
    const button = block("private");
    expect(button).toHaveAccessibleName(expect.stringMatching(new RegExp(`, ${VISIBILITY_LABELS.private}$`)));
    const lock = button.querySelector("svg.lucide-lock");
    expect(lock).not.toBeNull();
    expect(lock).toHaveAttribute("aria-hidden", "true");
    // The text sits on the member fill, so a block never gets the hatch.
    expect(button).not.toHaveClass("bg-hatch");
  });

  it.each(["shared", "family"] as const)("shows no lock on a %s block", (visibility) => {
    const button = block(visibility);
    expect(button.querySelector("svg.lucide-lock")).toBeNull();
    expect(button).toHaveAccessibleName(expect.not.stringContaining(VISIBILITY_LABELS.private));
  });

  it("sets the hour labels in mono figures", () => {
    block("shared");
    expect(screen.getByText("7 AM")).toHaveClass("mono-figures");
  });
});

describe("a week block for an imported event (T23, #78)", () => {
  it("draws the imported icon and ends its name with the source", () => {
    const event = makeEvent({
      id: "imp",
      title: "Open house",
      visibility: "family",
      calendar_type: "family",
      start_time: "2026-12-08T15:00:00.000Z",
      end_time: "2026-12-08T16:00:00.000Z",
      feedId: "feed-1",
      feedName: "Example School",
    });
    render(<WeekTimeGrid week={WEEK} events={[event]} members={MEMBERS} timeZone="UTC" onOpenEvent={vi.fn()} />);
    const button = screen.getByRole("button", { name: /^Open house,/ });
    expect(button).toHaveAccessibleName(expect.stringMatching(/, imported from Example School$/));
    expect(button.querySelector("svg.lucide-calendar-arrow-down")).toHaveAttribute("aria-hidden", "true");
  });
});
