import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HOME_COPY } from "@/lib/copy";
import type { PulseColumn } from "@/lib/calendar/pulse";
import { PulseBar } from "./pulse-bar";

const columns: PulseColumn[] = [
  { key: "m-me", name: "Pat", color: "#2563eb", isYou: true, count: 3 },
  { key: "m-mia", name: "Mia", color: "#9333ea", isYou: false, count: 1 },
  { key: "m-leo", name: "Leo", color: "#ea580c", isYou: false, count: 0 },
  { key: "family", name: "Family", color: "#6b7280", isYou: false, count: 2 },
];

function show(selected: string | null = null) {
  const onSelect = vi.fn();
  render(<PulseBar columns={columns} selected={selected} onSelect={onSelect} />);
  return { onSelect };
}

const region = () => screen.getByRole("region", { name: HOME_COPY.membersHeading });

describe("PulseBar", () => {
  it("has one toggle button per column, with the name and today's count in its name", () => {
    show();
    const buttons = within(region()).getAllByRole("button");
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual([
      "Pat, you, 3 events today",
      "Mia, 1 event today",
      "Leo, 0 events today",
      "Family, 2 events today",
    ]);
  });

  it("shows each name and count as text", () => {
    show();
    const mia = screen.getByRole("button", { name: /^Mia,/ });
    expect(within(mia).getByText("Mia")).toBeInTheDocument();
    expect(within(mia).getByText("1")).toBeInTheDocument();
  });

  it("shows You on the viewer's column only", () => {
    show();
    expect(screen.getAllByText(HOME_COPY.pulseYou)).toHaveLength(1);
    expect(within(screen.getByRole("button", { name: /^Pat,/ })).getByText(HOME_COPY.pulseYou)).toBeInTheDocument();
  });

  it("marks nothing pressed when nothing is selected, and draws no check", () => {
    show();
    for (const button of within(region()).getAllByRole("button")) expect(button).toHaveAttribute("aria-pressed", "false");
    expect(region().querySelector("[data-check]")).toBeNull();
  });

  it("marks the selected column pressed and draws a check in it", () => {
    show("m-mia");
    const mia = screen.getByRole("button", { name: /^Mia,/ });
    expect(mia).toHaveAttribute("aria-pressed", "true");
    expect(mia.querySelector("[data-check]")).not.toBeNull();
    expect(screen.getByRole("button", { name: /^Leo,/ })).toHaveAttribute("aria-pressed", "false");
  });

  it("selects a column on press and clears it when the selected one is pressed again", () => {
    const { onSelect } = show();
    fireEvent.click(screen.getByRole("button", { name: /^Mia,/ }));
    expect(onSelect).toHaveBeenCalledWith("m-mia");
  });

  it("clears the selection when the selected column is pressed", () => {
    const { onSelect } = show("m-mia");
    fireEvent.click(screen.getByRole("button", { name: /^Mia,/ }));
    expect(onSelect).toHaveBeenCalledWith(null);
  });

  it("selects the Family column too", () => {
    const { onSelect } = show();
    fireEvent.click(screen.getByRole("button", { name: /^Family,/ }));
    expect(onSelect).toHaveBeenCalledWith("family");
  });

  it("scrolls sideways inside itself", () => {
    show();
    expect(region().querySelector("ul")?.className).toContain("overflow-x-auto");
  });
});
