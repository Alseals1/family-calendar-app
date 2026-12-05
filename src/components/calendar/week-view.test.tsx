import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dayLabel, weekdayLabels, weekHeaderLabel } from "@/lib/calendar/labels";
import { CALENDAR_COPY } from "@/lib/copy";
import { toAllDayRange } from "@/lib/dates/all-day";
import { localDateTimeToUtc } from "@/lib/dates/zoned";
import { makeEvent, MEMBERS } from "@/lib/events/fixtures";
import type { CalendarEvent } from "@/lib/events/schema";
import { WeekView } from "./week-view";

const CHICAGO = "America/Chicago";

function mockScreen(wide: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({
      matches: wide,
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  );
}

beforeEach(() => {
  // jsdom has no layout: scrollTo is called by the time grid.
  Element.prototype.scrollTo = vi.fn();
});
afterEach(() => vi.unstubAllGlobals());

function allDay(id: string, startDate: string, endDate: string, title = id): CalendarEvent {
  const { startTime, endTime } = toAllDayRange(startDate, endDate);
  return makeEvent({ id, title, is_all_day: true, start_time: startTime, end_time: endTime });
}

function timed(id: string, date: string, start: string, end: string, title = id, endDate = date): CalendarEvent {
  return makeEvent({
    id,
    title,
    start_time: localDateTimeToUtc(date, start, CHICAGO),
    end_time: localDateTimeToUtc(endDate, end, CHICAGO),
  });
}

function show(over: Partial<Parameters<typeof WeekView>[0]> = {}) {
  const handlers = { onSelectDate: vi.fn(), onOpenEvent: vi.fn() };
  const utils = render(
    <WeekView
      date="2026-12-03"
      today="2026-12-03"
      timeZone={CHICAGO}
      weekStartsOn={0}
      members={MEMBERS}
      events={[]}
      selectedDate={null}
      {...handlers}
      {...over}
    />,
  );
  return { ...handlers, ...utils };
}

const dayButtons = () => screen.getAllByRole("button", { name: /New event on / });
const headerName = (date: string, column: number, weekStartsOn: 0 | 1 = 0) =>
  weekHeaderLabel(date, weekdayLabels(weekStartsOn)[column]);
const eventButton = (title: string) => screen.getByRole("button", { name: new RegExp(`^${title},`) });

describe("WeekView on a wide screen", () => {
  beforeEach(() => mockScreen(true));

  it("shows 7 day buttons from Sunday to Saturday across a year boundary", () => {
    show({ date: "2026-12-31" });
    expect(dayButtons()).toHaveLength(7);
    expect(dayButtons()[0]).toHaveAccessibleName(headerName("2026-12-27", 0));
    expect(dayButtons()[6]).toHaveAccessibleName(headerName("2027-01-02", 6));
  });

  it("starts on Monday when asked to", () => {
    show({ date: "2026-12-31", weekStartsOn: 1 });
    expect(dayButtons()[0]).toHaveAccessibleName(headerName("2026-12-28", 0, 1));
    expect(dayButtons()[6]).toHaveAccessibleName(headerName("2027-01-03", 6, 1));
  });

  it("marks only today", () => {
    show();
    const current = dayButtons().filter((b) => b.getAttribute("aria-current") === "date");
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveAccessibleName(headerName("2026-12-03", 4));
  });

  it("selects a day when its header is clicked", () => {
    const { onSelectDate } = show();
    fireEvent.click(screen.getByRole("button", { name: headerName("2026-12-01", 2) }));
    expect(onSelectDate).toHaveBeenCalledWith("2026-12-01");
  });

  it("labels the 24 hours", () => {
    show();
    expect(screen.getByText("12 AM")).toBeInTheDocument();
    expect(screen.getByText("12 PM")).toBeInTheDocument();
    expect(screen.getByText("11 PM")).toBeInTheDocument();
  });

  it("puts the all-day strip before the time grid, and an all-day event before a timed one", () => {
    show({ events: [timed("dentist", "2026-12-03", "10:00", "11:00", "Dentist"), allDay("holiday", "2026-12-03", "2026-12-03", "Holiday")] });
    const holiday = eventButton("Holiday");
    const dentist = eventButton("Dentist");
    expect(holiday.compareDocumentPosition(dentist) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(holiday.closest("[data-day-column]")).toBeNull();
  });

  it("puts a timed event in its day's column", () => {
    show({ events: [timed("dentist", "2026-12-03", "10:00", "11:00", "Dentist"), timed("swim", "2026-12-05", "16:00", "17:00", "Swim")] });
    expect(eventButton("Dentist").closest("[data-day-column]")).toHaveAttribute("data-day-column", "2026-12-03");
    expect(eventButton("Swim").closest("[data-day-column]")).toHaveAttribute("data-day-column", "2026-12-05");
  });

  it("draws a multi-day timed event in the strip, not in a day column", () => {
    show({ events: [timed("camp", "2026-12-02", "20:00", "08:00", "Camp", "2026-12-04")] });
    expect(eventButton("Camp").closest("[data-day-column]")).toBeNull();
  });

  it("places a block by its start and end time", () => {
    show({ events: [timed("dentist", "2026-12-03", "06:00", "12:00", "Dentist")] });
    const style = eventButton("Dentist").style;
    expect(style.top).toBe("25%");
    expect(style.height).toBe("25%");
  });

  it("shares the width of a day column between overlapping events", () => {
    show({ events: [timed("a", "2026-12-03", "09:00", "10:00", "Alpha"), timed("b", "2026-12-03", "09:30", "10:30", "Beta")] });
    expect(eventButton("Alpha").style.width).toBe("50%");
    expect(eventButton("Alpha").style.left).toBe("0%");
    expect(eventButton("Beta").style.left).toBe("50%");
  });

  describe("scroll position", () => {
    const original = Object.getOwnPropertyDescriptor(Element.prototype, "scrollTop");
    const writes = vi.fn();

    beforeEach(() => {
      writes.mockClear();
      Object.defineProperty(Element.prototype, "scrollTop", {
        configurable: true,
        get: () => 0,
        set: (value: number) => writes(value),
      });
    });
    afterEach(() => {
      if (original) Object.defineProperty(Element.prototype, "scrollTop", original);
    });

    const weekProps = (date: string) => ({
      date,
      today: "2026-12-03",
      timeZone: CHICAGO,
      weekStartsOn: 0 as const,
      members: MEMBERS,
      events: [],
      selectedDate: null,
      onSelectDate: vi.fn(),
      onOpenEvent: vi.fn(),
    });

    it("scrolls to the start hour on first render only, not on a re-render of the same week", () => {
      const { rerender } = render(<WeekView {...weekProps("2026-12-03")} />);
      const first = writes.mock.calls.length;
      expect(first).toBeGreaterThan(0);
      rerender(<WeekView {...weekProps("2026-12-03")} selectedDate="2026-12-01" />);
      rerender(<WeekView {...weekProps("2026-12-03")} selectedDate="2026-12-02" />);
      expect(writes.mock.calls.length).toBe(first);
    });

    it("scrolls again when the week changes", () => {
      const { rerender } = render(<WeekView {...weekProps("2026-12-03")} />);
      const first = writes.mock.calls.length;
      rerender(<WeekView {...weekProps("2026-12-10")} />);
      expect(writes.mock.calls.length).toBeGreaterThan(first);
    });
  });

  it("opens an event from its block", () => {
    const { onOpenEvent } = show({ events: [timed("dentist", "2026-12-03", "10:00", "11:00", "Dentist")] });
    fireEvent.click(eventButton("Dentist"));
    expect(onOpenEvent).toHaveBeenCalledWith("dentist");
  });

  it("names a block like a chip: title, then the day and time", () => {
    show({ events: [timed("dentist", "2026-12-03", "10:00", "11:00", "Dentist")] });
    expect(screen.getByRole("button", { name: "Dentist, Thu, Dec 3 · 10:00 AM" })).toBeInTheDocument();
  });
});

describe("WeekView on a phone", () => {
  beforeEach(() => mockScreen(false));

  const headings = () => screen.getAllByRole("heading", { level: 3 });

  it("lists seven day sections in order, never a grid", () => {
    show();
    expect(headings().map((h) => h.textContent)).toEqual(
      ["2026-11-29", "2026-11-30", "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05"].map(dayLabel),
    );
    expect(document.querySelector("[data-day-column]")).toBeNull();
  });

  it("marks today with aria-current and a badge", () => {
    show();
    const current = headings().filter((h) => h.getAttribute("aria-current") === "date");
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveTextContent(dayLabel("2026-12-03"));
    const section = current[0].closest("section") as HTMLElement;
    expect(within(section).getByText(CALENDAR_COPY.todayBadge)).toBeInTheDocument();
    expect(screen.getAllByText(CALENDAR_COPY.todayBadge)).toHaveLength(1);
  });

  it("says No events on an empty day", () => {
    show();
    expect(screen.getAllByText(CALENDAR_COPY.noEventsDay)).toHaveLength(7);
  });

  it("puts all-day events before timed ones inside a day", () => {
    show({ events: [timed("dentist", "2026-12-03", "10:00", "11:00", "Dentist"), allDay("holiday", "2026-12-03", "2026-12-03", "Holiday")] });
    const heading = screen.getByRole("heading", { level: 3, name: dayLabel("2026-12-03") });
    const section = heading.closest("section") as HTMLElement;
    const rows = within(section).getAllByRole("button", { name: /^(Holiday|Dentist),/ });
    expect(rows.map((r) => r.textContent)).toEqual([expect.stringContaining("Holiday"), expect.stringContaining("Dentist")]);
    expect(within(section).getByText("All day")).toBeInTheDocument();
    expect(within(section).getByText("10:00 AM – 11:00 AM")).toBeInTheDocument();
    expect(within(section).queryByText(CALENDAR_COPY.noEventsDay)).toBeNull();
  });

  it("shows a multi-day event on every day it covers", () => {
    show({ events: [allDay("trip", "2026-12-01", "2026-12-03", "Trip")] });
    expect(screen.getAllByRole("button", { name: /^Trip,/ })).toHaveLength(3);
  });

  it("has an add button for each day that selects it", () => {
    const { onSelectDate } = show();
    expect(dayButtons()).toHaveLength(7);
    fireEvent.click(screen.getByRole("button", { name: CALENDAR_COPY.newEventOn(dayLabel("2026-12-02")) }));
    expect(onSelectDate).toHaveBeenCalledWith("2026-12-02");
  });

  it("opens an event from its row", () => {
    const { onOpenEvent } = show({ events: [timed("dentist", "2026-12-03", "10:00", "11:00", "Dentist")] });
    fireEvent.click(eventButton("Dentist"));
    expect(onOpenEvent).toHaveBeenCalledWith("dentist");
  });
});
