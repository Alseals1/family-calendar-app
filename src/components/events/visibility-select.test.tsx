import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { EVENT_COPY, VISIBILITY_LABELS } from "@/lib/copy";
import { VisibilitySelect } from "./visibility-select";

function labels(): (string | null | undefined)[] {
  return screen.getAllByRole("radio").map((radio) => radio.closest("label")?.textContent);
}

describe("VisibilitySelect", () => {
  it("offers the three options with the exact labels, in order", () => {
    render(<VisibilitySelect value="private" onChange={() => {}} disabled={false} />);
    expect(labels()).toEqual([
      "Private — Only you",
      "Shared — You and your spouse",
      "Family — Visible to the family",
    ]);
    expect(labels()).toEqual([
      VISIBILITY_LABELS.private,
      VISIBILITY_LABELS.shared,
      VISIBILITY_LABELS.family,
    ]);
  });

  it("is a group named by its legend, with the value checked", () => {
    render(<VisibilitySelect value="shared" onChange={() => {}} disabled={false} />);
    expect(screen.getByRole("group", { name: EVENT_COPY.visibilityLabel })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: VISIBILITY_LABELS.shared })).toBeChecked();
    expect(screen.getByRole("radio", { name: VISIBILITY_LABELS.private })).not.toBeChecked();
  });

  it("reports the chosen visibility", () => {
    const onChange = vi.fn();
    render(<VisibilitySelect value="private" onChange={onChange} disabled={false} />);
    fireEvent.click(screen.getByRole("radio", { name: VISIBILITY_LABELS.family }));
    expect(onChange).toHaveBeenCalledWith("family");
  });

  it("disables every radio and shows the hint", () => {
    render(
      <VisibilitySelect value="family" onChange={() => {}} disabled hint={EVENT_COPY.visibilityLocked} />,
    );
    for (const radio of screen.getAllByRole("radio")) expect(radio).toBeDisabled();
    expect(screen.getByText(EVENT_COPY.visibilityLocked)).toBeInTheDocument();
  });

  it("shows an error", () => {
    render(<VisibilitySelect value="private" onChange={() => {}} disabled={false} error="Pick one." />);
    expect(screen.getByText("Pick one.")).toBeInTheDocument();
  });
});
