import { fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { CALENDAR_COPY } from "@/lib/copy";
import { CalendarToolbar } from "./toolbar";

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

describe("CalendarToolbar", () => {
  it("shows the month as a polite live heading", () => {
    render(<CalendarToolbar month="2026-11" onToday={() => {}} />);
    const heading = screen.getByRole("heading", { level: 2, name: "November 2026" });
    expect(heading).toHaveAttribute("aria-live", "polite");
  });

  it("links to the previous month, the next month and today", () => {
    render(<CalendarToolbar month="2026-11" onToday={() => {}} />);
    expect(screen.getByRole("link", { name: CALENDAR_COPY.previousMonth })).toHaveAttribute("href", "/calendar?month=2026-10");
    expect(screen.getByRole("link", { name: CALENDAR_COPY.nextMonth })).toHaveAttribute("href", "/calendar?month=2026-12");
    expect(screen.getByRole("link", { name: CALENDAR_COPY.today })).toHaveAttribute("href", "/calendar");
  });

  it("wraps the year", () => {
    render(<CalendarToolbar month="2026-12" onToday={() => {}} />);
    expect(screen.getByRole("link", { name: CALENDAR_COPY.nextMonth })).toHaveAttribute("href", "/calendar?month=2027-01");
  });

  it("calls onToday when Today is clicked", () => {
    const onToday = vi.fn();
    render(<CalendarToolbar month="2026-11" onToday={onToday} />);
    fireEvent.click(screen.getByRole("link", { name: CALENDAR_COPY.today }));
    expect(onToday).toHaveBeenCalledTimes(1);
  });
});
