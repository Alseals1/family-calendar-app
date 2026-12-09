import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { NavLinks } from "./nav-links";

const EXPECTED = [
  ["Home", "/home"],
  ["Calendar", "/calendar"],
  ["Family", "/family"],
  ["Settings", "/settings"],
] as const;

describe.each(["sidebar", "tabbar"] as const)("NavLinks (%s)", (variant) => {
  it("renders the four links in order with their hrefs", () => {
    render(<NavLinks pathname="/home" variant={variant} />);
    const links = screen.getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual(EXPECTED.map(([label]) => label));
    expect(links.map((link) => link.getAttribute("href"))).toEqual(EXPECTED.map(([, href]) => href));
  });

  it("marks only the current item with aria-current", () => {
    render(<NavLinks pathname="/family" variant={variant} />);
    expect(screen.getByRole("link", { name: "Family" })).toHaveAttribute("aria-current", "page");
    for (const name of ["Home", "Calendar", "Settings"]) {
      expect(screen.getByRole("link", { name })).not.toHaveAttribute("aria-current");
    }
  });

  it("marks Calendar for a path below it", () => {
    render(<NavLinks pathname="/calendar/anything" variant={variant} />);
    expect(screen.getByRole("link", { name: "Calendar" })).toHaveAttribute("aria-current", "page");
  });

  it("marks nothing outside the four screens", () => {
    render(<NavLinks pathname="/onboarding" variant={variant} />);
    for (const link of screen.getAllByRole("link")) expect(link).not.toHaveAttribute("aria-current");
  });
});

describe("NavLinks selected state (DESIGN.md, Nav)", () => {
  it("marks the sidebar item with ink, bold and a 2 px accent rule on the left", () => {
    render(<NavLinks pathname="/family" variant="sidebar" />);
    const link = screen.getByRole("link", { name: "Family" });
    expect(link).toHaveClass("font-bold", "text-foreground", "before:w-0.5", "before:left-0", "before:bg-primary");
  });

  it("marks the tab bar item with ink, extrabold and a 3 px accent rule on top", () => {
    render(<NavLinks pathname="/family" variant="tabbar" />);
    const link = screen.getByRole("link", { name: "Family" });
    expect(link).toHaveClass("font-extrabold", "text-foreground", "before:h-0.75", "before:top-0", "before:bg-primary");
  });
});
