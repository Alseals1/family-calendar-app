import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PageHeader } from "./page-header";

describe("PageHeader", () => {
  it("renders the title as the only h1", () => {
    render(<PageHeader title="Family" />);
    expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
    expect(screen.getByRole("heading", { level: 1, name: "Family" })).toBeInTheDocument();
  });

  it("shows the description when given", () => {
    render(<PageHeader title="Family" description="The Smiths" />);
    expect(screen.getByText("The Smiths")).toBeInTheDocument();
  });

  it("renders no description when none is given", () => {
    const { container } = render(<PageHeader title="Family" />);
    expect(container.querySelector("p")).toBeNull();
  });

  it("draws no masthead rule under the title (D-28)", () => {
    const { container } = render(<PageHeader title="Family" />);
    const header = container.querySelector("header");
    expect(header?.className).not.toMatch(/border-b/);
  });

  it("sets the title in the wide display face, Michroma (D-30 Night Calendar)", () => {
    render(<PageHeader title="Family" />);
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading).toHaveClass("font-display-date");
    expect(heading.className).not.toMatch(/font-extrabold/);
  });

  it("renders the actions", () => {
    render(<PageHeader title="Family" actions={<button type="button">Add</button>} />);
    expect(screen.getByRole("button", { name: "Add" })).toBeInTheDocument();
  });
});
