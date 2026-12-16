import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { VISIBILITY_LABELS } from "@/lib/copy";
import { makeEvent, MEMBERS } from "@/lib/events/fixtures";
import { EventChip } from "./event-chip";

function chip(visibility: "private" | "shared") {
  const event = makeEvent({ id: visibility, title: "Dentist", visibility });
  const segment = { event, startCol: 0, span: 1, lane: 0, continuesBefore: false, continuesAfter: false };
  render(
    <EventChip
      segment={segment}
      firstDate="2026-12-03"
      lastDate="2026-12-03"
      members={MEMBERS}
      timeZone="UTC"
      onOpen={vi.fn()}
    />,
  );
  return screen.getByRole("button");
}

// Text on a chip sits on the member fill and must keep 4.5:1, so a chip draws neither the hatch nor
// the lock (D-28); the private label is in its name.
describe("a month chip", () => {
  it("carries the private label in its name, with no lock and no hatch", () => {
    const button = chip("private");
    expect(button).toHaveAccessibleName(expect.stringMatching(new RegExp(`^Dentist, .*, ${VISIBILITY_LABELS.private}$`)));
    expect(button.querySelector("svg.lucide-lock")).toBeNull();
    expect(button).not.toHaveClass("bg-hatch");
  });

  it("adds no label to a shared chip", () => {
    expect(chip("shared")).toHaveAccessibleName(expect.not.stringContaining(VISIBILITY_LABELS.private));
  });
});

describe("a month chip for an imported event (T23, #78)", () => {
  it("names the source, with no icon", () => {
    const event = makeEvent({ id: "imp", title: "Open house", visibility: "family", feedId: "f", feedName: "Example School" });
    const segment = { event, startCol: 0, span: 1, lane: 0, continuesBefore: false, continuesAfter: false };
    render(
      <EventChip segment={segment} firstDate="2026-12-03" lastDate="2026-12-03" members={MEMBERS} timeZone="UTC" onOpen={vi.fn()} />,
    );
    const button = screen.getByRole("button");
    expect(button).toHaveAccessibleName(expect.stringMatching(/^Open house, .*, imported from Example School$/));
    expect(button.querySelector("svg.lucide-calendar-arrow-down")).toBeNull();
  });
});
