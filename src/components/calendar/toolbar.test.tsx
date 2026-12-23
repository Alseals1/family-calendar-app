import { fireEvent, render, screen } from "@testing-library/react";
import { createRef, type ReactNode } from "react";
import { describe, expect, it, vi } from "vitest";
import { CALENDAR_COPY } from "@/lib/copy";
import { toolbarNav } from "@/lib/calendar/view";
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

const month = (m: string) => toolbarNav({ view: "month", month: m, anchor: `${m}-01`, weekStartsOn: 0 });
const week = (anchor: string) => toolbarNav({ view: "week", month: anchor.slice(0, 7), anchor, weekStartsOn: 0 });
const agenda = (anchor: string) => toolbarNav({ view: "agenda", month: anchor.slice(0, 7), anchor, weekStartsOn: 0 });

describe("CalendarToolbar", () => {
  it("shows the title as a polite live heading", () => {
    render(<CalendarToolbar nav={month("2026-11")} onToday={() => {}} />);
    const heading = screen.getByRole("heading", { level: 2, name: "November 2026" });
    expect(heading).toHaveAttribute("aria-live", "polite");
  });

  it("hands its heading to the screen as a focus target that adds no Tab stop", () => {
    const headingRef = createRef<HTMLHeadingElement>();
    render(<CalendarToolbar nav={month("2026-11")} onToday={() => {}} headingRef={headingRef} />);
    const heading = screen.getByRole("heading", { level: 2, name: "November 2026" });
    expect(headingRef.current).toBe(heading);
    expect(heading).toHaveAttribute("tabindex", "-1");
  });

  it("links to the previous month, the next month and today", () => {
    render(<CalendarToolbar nav={month("2026-11")} onToday={() => {}} />);
    expect(screen.getByRole("link", { name: CALENDAR_COPY.previousMonth })).toHaveAttribute("href", "/calendar?month=2026-10");
    expect(screen.getByRole("link", { name: CALENDAR_COPY.nextMonth })).toHaveAttribute("href", "/calendar?month=2026-12");
    expect(screen.getByRole("link", { name: CALENDAR_COPY.today })).toHaveAttribute("href", "/calendar?view=month");
  });

  it("wraps the year", () => {
    render(<CalendarToolbar nav={month("2026-12")} onToday={() => {}} />);
    expect(screen.getByRole("link", { name: CALENDAR_COPY.nextMonth })).toHaveAttribute("href", "/calendar?month=2027-01");
  });

  it("calls onToday when Today is clicked", () => {
    const onToday = vi.fn();
    render(<CalendarToolbar nav={month("2026-11")} onToday={onToday} />);
    fireEvent.click(screen.getByRole("link", { name: CALENDAR_COPY.today }));
    expect(onToday).toHaveBeenCalledTimes(1);
  });

  it("week: shows the week range and moves by 7 days", () => {
    render(<CalendarToolbar nav={week("2026-12-03")} onToday={() => {}} />);
    expect(screen.getByRole("heading", { level: 2, name: "Nov 29 – Dec 5, 2026" })).toHaveAttribute("aria-live", "polite");
    expect(screen.getByRole("link", { name: CALENDAR_COPY.previousWeek })).toHaveAttribute("href", "/calendar?view=week&date=2026-11-26");
    expect(screen.getByRole("link", { name: CALENDAR_COPY.nextWeek })).toHaveAttribute("href", "/calendar?view=week&date=2026-12-10");
    expect(screen.getByRole("link", { name: CALENDAR_COPY.today })).toHaveAttribute("href", "/calendar?view=week");
  });

  it("agenda: shows the 30-day range and moves by 30 days", () => {
    render(<CalendarToolbar nav={agenda("2026-12-03")} onToday={() => {}} />);
    expect(screen.getByRole("heading", { level: 2, name: "Dec 3, 2026 – Jan 1, 2027" })).toHaveAttribute("aria-live", "polite");
    expect(screen.getByRole("link", { name: CALENDAR_COPY.previous30Days })).toHaveAttribute("href", "/calendar?view=agenda&date=2026-11-03");
    expect(screen.getByRole("link", { name: CALENDAR_COPY.next30Days })).toHaveAttribute("href", "/calendar?view=agenda&date=2027-01-02");
    expect(screen.getByRole("link", { name: CALENDAR_COPY.today })).toHaveAttribute("href", "/calendar?view=agenda");
  });
});
