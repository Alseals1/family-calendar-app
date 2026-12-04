import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { NEUTRAL_EVENT_COLOR } from "@/lib/colors/palette";
import { readableTextColor } from "@/lib/colors/contrast";
import { dayLabel } from "@/lib/calendar/labels";
import { CALENDAR_COPY } from "@/lib/copy";
import { toAllDayRange } from "@/lib/dates/all-day";
import { makeEvent, MEMBERS } from "@/lib/events/fixtures";
import type { CalendarEvent } from "@/lib/events/schema";
import { MonthView } from "./month-view";

function allDay(id: string, startDate: string, endDate: string, over: Partial<CalendarEvent> = {}) {
  const { startTime, endTime } = toAllDayRange(startDate, endDate);
  return makeEvent({ id, is_all_day: true, start_time: startTime, end_time: endTime, ...over });
}

function show(over: Partial<Parameters<typeof MonthView>[0]> = {}) {
  const handlers = { onSelectDate: vi.fn(), onOpenEvent: vi.fn(), onShowMore: vi.fn() };
  const utils = render(
    <MonthView
      month="2026-11"
      today="2026-11-18"
      timeZone="America/Chicago"
      weekStartsOn={0}
      members={MEMBERS}
      events={[]}
      maxLanes={3}
      selectedDate={null}
      {...handlers}
      {...over}
    />,
  );
  return { ...handlers, ...utils };
}

const dayButtons = () => screen.getAllByRole("button", { name: /^New event on / });

describe("MonthView grid", () => {
  it("starts on Sunday: 5 weeks from Nov 1", () => {
    show({ weekStartsOn: 0 });
    expect(dayButtons()).toHaveLength(35);
    expect(dayButtons()[0]).toHaveAccessibleName(CALENDAR_COPY.newEventOn(dayLabel("2026-11-01")));
    expect(screen.getByText("Sun")).toBeInTheDocument();
    expect(screen.getAllByText(/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)$/)[0]).toHaveTextContent("Sun");
  });

  it("starts on Monday: 6 weeks from Oct 26", () => {
    show({ weekStartsOn: 1 });
    expect(dayButtons()).toHaveLength(42);
    expect(dayButtons()[0]).toHaveAccessibleName(CALENDAR_COPY.newEventOn(dayLabel("2026-10-26")));
    expect(screen.getAllByText(/^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)$/)[0]).toHaveTextContent("Mon");
  });

  it("covers June 2026 with both week starts", () => {
    const { unmount } = show({ month: "2026-06", today: "2026-06-10", weekStartsOn: 0 });
    expect(dayButtons()).toHaveLength(35);
    expect(dayButtons()[0]).toHaveAccessibleName(CALENDAR_COPY.newEventOn(dayLabel("2026-05-31")));
    unmount();
    show({ month: "2026-06", today: "2026-06-10", weekStartsOn: 1 });
    expect(dayButtons()).toHaveLength(35);
    expect(dayButtons()[0]).toHaveAccessibleName(CALENDAR_COPY.newEventOn(dayLabel("2026-06-01")));
  });

  it("highlights only today", () => {
    show();
    const current = dayButtons().filter((b) => b.getAttribute("aria-current") === "date");
    expect(current).toHaveLength(1);
    expect(current[0]).toHaveAccessibleName(CALENDAR_COPY.newEventOn(dayLabel("2026-11-18")));
  });

  it("marks the selected day", () => {
    show({ selectedDate: "2026-11-20" });
    const selected = dayButtons().filter((b) => b.getAttribute("data-selected") === "true");
    expect(selected).toHaveLength(1);
    expect(selected[0]).toHaveAccessibleName(CALENDAR_COPY.newEventOn(dayLabel("2026-11-20")));
  });

  it("selects a day when it is tapped", () => {
    const { onSelectDate } = show();
    fireEvent.click(screen.getByRole("button", { name: CALENDAR_COPY.newEventOn(dayLabel("2026-11-20")) }));
    expect(onSelectDate).toHaveBeenCalledWith("2026-11-20");
  });
});

describe("MonthView events", () => {
  it("puts a timed event on its local day in the viewer's zone", () => {
    const event = makeEvent({ id: "late", title: "Late call", start_time: "2026-11-10T03:00:00Z", end_time: "2026-11-10T04:00:00Z" });
    const { rerender, ...rest } = show({ events: [event] });
    expect(screen.getByRole("button", { name: /^Late call/ })).toHaveAttribute("data-start", "2026-11-09");
    rerender(
      <MonthView
        month="2026-11"
        today="2026-11-18"
        timeZone="Asia/Tokyo"
        weekStartsOn={0}
        members={MEMBERS}
        events={[event]}
        maxLanes={3}
        selectedDate={null}
        onSelectDate={rest.onSelectDate}
        onOpenEvent={rest.onOpenEvent}
        onShowMore={rest.onShowMore}
      />,
    );
    expect(screen.getByRole("button", { name: /^Late call/ })).toHaveAttribute("data-start", "2026-11-10");
  });

  it("never shifts an all-day event", () => {
    for (const timeZone of ["America/Chicago", "Asia/Tokyo"]) {
      const { unmount } = show({ timeZone, events: [allDay("trip", "2026-11-12", "2026-11-13", { title: "Trip" })] });
      const chip = screen.getByRole("button", { name: /^Trip/ });
      expect(chip).toHaveAttribute("data-start", "2026-11-12");
      expect(chip).toHaveAttribute("data-end", "2026-11-13");
      unmount();
    }
  });

  it("draws a bar for each week row an event crosses", () => {
    show({ events: [allDay("camp", "2026-11-06", "2026-11-09", { title: "Camp" })] });
    const bars = screen.getAllByRole("button", { name: /^Camp/ });
    expect(bars).toHaveLength(2);
    expect(bars[0]).toHaveAttribute("data-start", "2026-11-06");
    expect(bars[0]).toHaveAttribute("data-end", "2026-11-07");
    expect(bars[0]).toHaveAttribute("data-continues-after");
    expect(bars[0]).not.toHaveAttribute("data-continues-before");
    expect(bars[1]).toHaveAttribute("data-start", "2026-11-08");
    expect(bars[1]).toHaveAttribute("data-end", "2026-11-09");
    expect(bars[1]).toHaveAttribute("data-continues-before");
    expect(bars[1]).not.toHaveAttribute("data-continues-after");
  });

  it("names a chip by its title and time, and opens it without selecting the day", () => {
    const event = makeEvent({ id: "e1", title: "Dentist", start_time: "2026-11-18T16:00:00Z", end_time: "2026-11-18T17:00:00Z" });
    const { onOpenEvent, onSelectDate } = show({ events: [event] });
    const chip = screen.getByRole("button", { name: "Dentist, Wed, Nov 18 · 10:00 AM" });
    fireEvent.click(chip);
    expect(onOpenEvent).toHaveBeenCalledWith("e1");
    expect(onSelectDate).not.toHaveBeenCalled();
  });

  it("fills a chip with the assigned member's color and a readable text color", () => {
    const event = makeEvent({ id: "e1", title: "Soccer", assignedMemberIds: ["m-kid1"], calendar_type: "family" });
    show({ events: [{ ...event, start_time: "2026-11-18T16:00:00Z", end_time: "2026-11-18T17:00:00Z" }] });
    expect(screen.getByRole("button", { name: /^Soccer/ })).toHaveStyle({
      backgroundColor: "#3c4d5e",
      color: readableTextColor("#3c4d5e"),
    });
  });

  it("draws an unassigned family event in the neutral color", () => {
    const event = makeEvent({
      id: "e1",
      title: "Chores",
      calendar_type: "family",
      start_time: "2026-11-18T16:00:00Z",
      end_time: "2026-11-18T17:00:00Z",
    });
    show({ events: [event] });
    expect(screen.getByRole("button", { name: /^Chores/ })).toHaveStyle({
      backgroundColor: NEUTRAL_EVENT_COLOR,
      color: readableTextColor(NEUTRAL_EVENT_COLOR),
    });
  });
});

describe("MonthView overflow", () => {
  const five = Array.from({ length: 5 }, (_, i) =>
    makeEvent({
      id: `e${i}`,
      title: `Event ${i}`,
      start_time: `2026-11-18T1${i}:00:00Z`,
      end_time: `2026-11-18T1${i}:30:00Z`,
    }),
  );

  it("shows at most maxLanes chips and a +N more button", () => {
    const { onShowMore } = show({ events: five, maxLanes: 3 });
    expect(screen.getAllByRole("button", { name: /^Event \d/ })).toHaveLength(3);
    const more = screen.getByRole("button", { name: CALENDAR_COPY.moreEventsLabel(2, dayLabel("2026-11-18")) });
    expect(more).toHaveTextContent("+2 more");
    fireEvent.click(more);
    expect(onShowMore).toHaveBeenCalledWith("2026-11-18");
  });

  it("shows fewer lanes on a narrow screen", () => {
    show({ events: five, maxLanes: 2 });
    expect(screen.getAllByRole("button", { name: /^Event \d/ })).toHaveLength(2);
    expect(screen.getByRole("button", { name: /^\d+ more events on / })).toHaveTextContent("+3 more");
  });

  it("shows no +N more when everything fits", () => {
    show({ events: five.slice(0, 3), maxLanes: 3 });
    expect(screen.queryByRole("button", { name: /more events on/ })).not.toBeInTheDocument();
    expect(within(document.body).getAllByRole("button", { name: /^Event \d/ })).toHaveLength(3);
  });
});
