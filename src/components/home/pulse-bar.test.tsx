import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { HOME_COPY } from "@/lib/copy";
import { PulseBar } from "./pulse-bar";

const COLUMNS = [
  { id: "alex", name: "Alex", color: "#2563eb", count: 2 },
  { id: "mia", name: "Mia", color: "#16a34a", count: 1 },
  { id: "family", name: "Family", color: "#6b7280", count: 0 },
];

const column = (name: string, count: number) => screen.getByRole("button", { name: HOME_COPY.pulseColumn(name, count) });

describe("PulseBar", () => {
  it("has a 64 px column per person with a color cap, the name and today's count", () => {
    render(<PulseBar columns={COLUMNS} selectedId={null} onSelect={vi.fn()} />);
    expect(screen.getByRole("group", { name: HOME_COPY.pulseLabel })).toBeInTheDocument();
    const alex = column("Alex", 2);
    expect(alex).toHaveTextContent("Alex");
    expect(alex).toHaveTextContent("2");
    expect(alex).toHaveClass("min-h-16");
    expect(alex.querySelector("[data-cap]")).toHaveStyle({ backgroundColor: "#2563eb" });
    expect(alex).toHaveAttribute("aria-pressed", "false");
    expect(column("Mia", 1)).toHaveAccessibleName("Mia, 1 event today");
    expect(column("Family", 0)).toHaveAccessibleName("Family, 0 events today");
  });

  it("shows a check, not only a color, on the selected column", () => {
    render(<PulseBar columns={COLUMNS} selectedId="mia" onSelect={vi.fn()} />);
    expect(column("Mia", 1)).toHaveAttribute("aria-pressed", "true");
    expect(column("Mia", 1).querySelector("svg.lucide-check")).not.toBeNull();
    expect(column("Alex", 2).querySelector("svg.lucide-check")).toBeNull();
  });

  it("selects a column, and clears it when it is tapped again", () => {
    const onSelect = vi.fn();
    const { rerender } = render(<PulseBar columns={COLUMNS} selectedId={null} onSelect={onSelect} />);
    fireEvent.click(column("Mia", 1));
    expect(onSelect).toHaveBeenLastCalledWith("mia");
    rerender(<PulseBar columns={COLUMNS} selectedId="mia" onSelect={onSelect} />);
    fireEvent.click(column("Mia", 1));
    expect(onSelect).toHaveBeenLastCalledWith(null);
  });

  it("says You only when there is a viewer", () => {
    const { rerender } = render(<PulseBar columns={COLUMNS} selectedId={null} onSelect={vi.fn()} />);
    expect(screen.queryByText(HOME_COPY.pulseYou)).toBeNull();
    rerender(<PulseBar columns={COLUMNS} selectedId={null} onSelect={vi.fn()} viewerMemberId="alex" />);
    expect(column("Alex", 2)).toHaveTextContent(HOME_COPY.pulseYou);
    expect(column("Mia", 1)).not.toHaveTextContent(HOME_COPY.pulseYou);
  });

  it("scrolls inside itself when the columns do not fit", () => {
    render(<PulseBar columns={COLUMNS} selectedId={null} onSelect={vi.fn()} />);
    expect(screen.getByRole("group")).toHaveClass("overflow-x-auto");
  });

  it("puts the name and count on one line when compact, and stays a 44 px target", () => {
    render(<PulseBar columns={COLUMNS} selectedId={null} onSelect={vi.fn()} compact />);
    expect(column("Alex", 2)).toHaveClass("min-h-11");
    expect(column("Alex", 2)).not.toHaveClass("min-h-16");
  });
});
