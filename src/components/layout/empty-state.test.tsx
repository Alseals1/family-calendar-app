import { render, screen } from "@testing-library/react";
import { House } from "lucide-react";
import { describe, expect, it } from "vitest";
import { EmptyState } from "./empty-state";

describe("EmptyState", () => {
  it("renders an h2 title and the body", () => {
    render(<EmptyState icon={House} title="Nothing yet" body="Events will appear here." />);
    expect(screen.getByRole("heading", { level: 2, name: "Nothing yet" })).toBeInTheDocument();
    expect(screen.getByText("Events will appear here.")).toBeInTheDocument();
  });

  it("hides the icon from assistive technology", () => {
    const { container } = render(<EmptyState icon={House} title="Nothing yet" body="Body" />);
    const svg = container.querySelector("svg");
    expect(svg).not.toBeNull();
    expect(svg).toHaveAttribute("aria-hidden", "true");
  });

  it("renders the action when given", () => {
    render(
      <EmptyState icon={House} title="T" body="B" action={<button type="button">Add event</button>} />,
    );
    expect(screen.getByRole("button", { name: "Add event" })).toBeInTheDocument();
  });
});
