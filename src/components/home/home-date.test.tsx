import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { HomeDate } from "./home-date";

describe("HomeDate (D-30 Night Calendar)", () => {
  it("shows the weekday, the day number in the display face, and the month", () => {
    render(<HomeDate dateKey="2026-12-09" />);
    expect(screen.getByText("Wednesday")).toBeInTheDocument();
    const day = screen.getByText("9");
    expect(day).toHaveClass("font-display-date");
    expect(screen.getByText("December")).toBeInTheDocument();
  });

  it("uses the calendar date of the key, not the viewer's zone", () => {
    render(<HomeDate dateKey="2027-01-01" />);
    expect(screen.getByText("Friday")).toBeInTheDocument();
    expect(screen.getByText("1")).toHaveClass("font-display-date");
    expect(screen.getByText("January")).toBeInTheDocument();
  });
});
