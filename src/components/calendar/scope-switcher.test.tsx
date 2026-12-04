import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { CALENDAR_COPY } from "@/lib/copy";
import { ScopeSwitcher } from "./scope-switcher";

describe("ScopeSwitcher", () => {
  it("has a group with an accessible name and the three exact labels, in order", () => {
    render(<ScopeSwitcher scope="all" onChange={() => {}} />);
    expect(screen.getByRole("group", { name: CALENDAR_COPY.scopeSwitcherLabel })).toBeInTheDocument();
    expect(screen.getAllByRole("button").map((b) => b.textContent)).toEqual(["My Calendar", "Family Calendar", "All visible"]);
  });

  it("marks only the current scope as pressed", () => {
    render(<ScopeSwitcher scope="family" onChange={() => {}} />);
    expect(screen.getByRole("button", { name: "Family Calendar" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "My Calendar" })).toHaveAttribute("aria-pressed", "false");
    expect(screen.getByRole("button", { name: "All visible" })).toHaveAttribute("aria-pressed", "false");
  });

  it("calls onChange with the scope that was clicked", () => {
    const onChange = vi.fn();
    render(<ScopeSwitcher scope="all" onChange={onChange} />);
    fireEvent.click(screen.getByRole("button", { name: "Family Calendar" }));
    expect(onChange).toHaveBeenLastCalledWith("family");
    fireEvent.click(screen.getByRole("button", { name: "My Calendar" }));
    expect(onChange).toHaveBeenLastCalledWith("my");
  });
});
