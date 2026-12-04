import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CALENDAR_COPY } from "@/lib/copy";
import { ViewSwitcher } from "./view-switcher";

// A plain anchor stands in for next/link, which needs the App Router in a browser.
vi.mock("next/link", () => ({
  default: ({ href, children, onClick, ...rest }: { href: string; children: ReactNode; onClick?: () => void }) => (
    <a
      href={href}
      onClick={(event) => {
        // jsdom cannot navigate, so keep the click in the page.
        event.preventDefault();
        onClick?.();
      }}
      {...rest}
    >
      {children}
    </a>
  ),
}));

const TARGETS = {
  month: "/calendar?view=month&month=2026-12",
  week: "/calendar?view=week&date=2026-12-03",
  agenda: "/calendar?view=agenda&date=2026-12-03",
};

afterEach(() => {
  document.cookie = "fc_calendar_view=; Path=/calendar; Max-Age=0";
  window.history.pushState({}, "", "/");
});

describe("ViewSwitcher", () => {
  it("is a labelled nav with Month, Week and Agenda links", () => {
    render(<ViewSwitcher view="month" targets={TARGETS} />);
    const nav = screen.getByRole("navigation", { name: CALENDAR_COPY.viewSwitcherLabel });
    expect(nav).toBeInTheDocument();
    expect(screen.getByRole("link", { name: CALENDAR_COPY.views.month })).toHaveAttribute("href", TARGETS.month);
    expect(screen.getByRole("link", { name: CALENDAR_COPY.views.week })).toHaveAttribute("href", TARGETS.week);
    expect(screen.getByRole("link", { name: CALENDAR_COPY.views.agenda })).toHaveAttribute("href", TARGETS.agenda);
  });

  it("marks only the active view as the current page", () => {
    render(<ViewSwitcher view="week" targets={TARGETS} />);
    expect(screen.getByRole("link", { name: "Week" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Month" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "Agenda" })).not.toHaveAttribute("aria-current");
  });

  it("writes the cookie for the view that was clicked", () => {
    window.history.pushState({}, "", "/calendar");
    render(<ViewSwitcher view="month" targets={TARGETS} />);
    fireEvent.click(screen.getByRole("link", { name: "Agenda" }));
    expect(document.cookie).toContain("fc_calendar_view=agenda");
  });
});
