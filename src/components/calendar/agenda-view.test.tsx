import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { dayLabel } from "@/lib/calendar/labels";
import { CALENDAR_COPY } from "@/lib/copy";
import { toAllDayRange } from "@/lib/dates/all-day";
import { localDateTimeToUtc } from "@/lib/dates/zoned";
import { makeEvent, MEMBERS } from "@/lib/events/fixtures";
import type { CalendarEvent } from "@/lib/events/schema";
import { AgendaView } from "./agenda-view";

const CHICAGO = "America/Chicago";

function allDay(id: string, startDate: string, endDate: string, title = id): CalendarEvent {
  const { startTime, endTime } = toAllDayRange(startDate, endDate);
  return makeEvent({ id, title, is_all_day: true, start_time: startTime, end_time: endTime });
}

function timed(id: string, date: string, start: string, end: string, title = id): CalendarEvent {
  return makeEvent({
    id,
    title,
    start_time: localDateTimeToUtc(date, start, CHICAGO),
    end_time: localDateTimeToUtc(date, end, CHICAGO),
  });
}

function show(events: CalendarEvent[]) {
  const onOpenEvent = vi.fn();
  render(<AgendaView start="2026-12-03" timeZone={CHICAGO} members={MEMBERS} events={events} onOpenEvent={onOpenEvent} />);
  return { onOpenEvent };
}

const headings = () => screen.getAllByRole("heading", { level: 3 });

describe("AgendaView", () => {
  it("groups events by day, in date order, leaving empty days out", () => {
    show([
      timed("c", "2026-12-20", "09:00", "10:00", "Concert"),
      timed("a", "2026-12-03", "09:00", "10:00", "Assembly"),
      timed("b", "2026-12-08", "09:00", "10:00", "Band"),
    ]);
    expect(headings().map((h) => h.textContent)).toEqual(["2026-12-03", "2026-12-08", "2026-12-20"].map(dayLabel));
    const section = screen.getByRole("heading", { level: 3, name: dayLabel("2026-12-08") }).closest("section") as HTMLElement;
    expect(within(section).getByRole("button", { name: /^Band,/ })).toBeInTheDocument();
    expect(within(section).queryByRole("button", { name: /^Concert,/ })).toBeNull();
  });

  it("puts all-day events above timed ones", () => {
    show([timed("late", "2026-12-04", "15:00", "16:00", "Late"), allDay("all", "2026-12-04", "2026-12-04", "Holiday"), timed("early", "2026-12-04", "08:00", "09:00", "Early")]);
    const section = screen.getByRole("heading", { level: 3, name: dayLabel("2026-12-04") }).closest("section") as HTMLElement;
    const rows = within(section).getAllByRole("button");
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringContaining("Holiday"),
      expect.stringContaining("Early"),
      expect.stringContaining("Late"),
    ]);
    expect(within(section).getByText("All day")).toBeInTheDocument();
    expect(within(section).getByText("8:00 AM – 9:00 AM")).toBeInTheDocument();
  });

  it("shows a multi-day event on each day it covers", () => {
    show([allDay("trip", "2026-12-04", "2026-12-06", "Trip")]);
    expect(headings().map((h) => h.textContent)).toEqual(["2026-12-04", "2026-12-05", "2026-12-06"].map(dayLabel));
    expect(screen.getAllByRole("button", { name: /^Trip,/ })).toHaveLength(3);
  });

  it("has no add buttons", () => {
    show([timed("a", "2026-12-03", "09:00", "10:00", "Assembly")]);
    expect(screen.queryByRole("button", { name: /^New event on / })).toBeNull();
  });

  it("opens an event from its row", () => {
    const { onOpenEvent } = show([timed("a", "2026-12-03", "09:00", "10:00", "Assembly")]);
    fireEvent.click(screen.getByRole("button", { name: "Assembly, 9:00 AM – 10:00 AM" }));
    expect(onOpenEvent).toHaveBeenCalledWith("a");
  });

  it("shows two occurrences of one series and opens each by its own key (T21)", () => {
    const first = { ...timed("series", "2026-12-03", "17:00", "18:00", "Practice"), key: "series:2026-12-03" };
    const second = { ...timed("series", "2026-12-10", "17:00", "18:00", "Practice"), key: "series:2026-12-10" };
    const { onOpenEvent } = show([first, second]);
    const rows = screen.getAllByRole("button", { name: /^Practice/ });
    expect(rows).toHaveLength(2);
    fireEvent.click(rows[1]);
    expect(onOpenEvent).toHaveBeenCalledWith("series:2026-12-10");
  });

  it("says so when the next 30 days are empty", () => {
    show([timed("far", "2027-02-01", "09:00", "10:00")]);
    expect(screen.getByText(CALENDAR_COPY.noEventsAgenda)).toBeInTheDocument();
    expect(screen.queryAllByRole("heading", { level: 3 })).toHaveLength(0);
  });
});
