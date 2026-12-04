import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { dayLabel } from "@/lib/calendar/labels";
import { EVENT_COPY } from "@/lib/copy";
import { toAllDayRange } from "@/lib/dates/all-day";
import { makeEvent, MEMBERS } from "@/lib/events/fixtures";
import { DayEventsDialog } from "./day-events-dialog";

const { startTime, endTime } = toAllDayRange("2026-11-18", "2026-11-18");
const EVENTS = [
  makeEvent({ id: "late", title: "Dinner", start_time: "2026-11-18T23:00:00Z", end_time: "2026-11-19T00:00:00Z" }),
  makeEvent({ id: "all", title: "Holiday", is_all_day: true, start_time: startTime, end_time: endTime }),
  makeEvent({ id: "early", title: "Dentist", start_time: "2026-11-18T15:00:00Z", end_time: "2026-11-18T16:00:00Z" }),
  makeEvent({ id: "elsewhere", title: "Other day", start_time: "2026-11-20T15:00:00Z", end_time: "2026-11-20T16:00:00Z" }),
];

function show(handlers = { onOpenEvent: vi.fn(), onClose: vi.fn() }) {
  render(
    <DayEventsDialog
      date="2026-11-18"
      events={EVENTS}
      members={MEMBERS}
      timeZone="America/Chicago"
      {...handlers}
    />,
  );
  return handlers;
}

describe("DayEventsDialog", () => {
  it("is titled with the day", () => {
    show();
    expect(screen.getByRole("dialog", { name: dayLabel("2026-11-18") })).toBeInTheDocument();
  });

  it("lists that day's events, all-day first and then by start time", () => {
    show();
    const dialog = screen.getByRole("dialog");
    const rows = within(dialog).getAllByRole("button", { name: /^(Holiday|Dentist|Dinner)/ });
    expect(rows.map((r) => r.textContent)).toEqual([
      expect.stringContaining("Holiday"),
      expect.stringContaining("Dentist"),
      expect.stringContaining("Dinner"),
    ]);
    expect(within(dialog).queryByText("Other day")).not.toBeInTheDocument();
  });

  it("opens an event when its row is clicked", () => {
    const { onOpenEvent } = show();
    fireEvent.click(screen.getByRole("button", { name: /^Dentist/ }));
    expect(onOpenEvent).toHaveBeenCalledWith("early");
  });

  it("closes from the Close button", () => {
    const { onClose } = show();
    fireEvent.click(screen.getByRole("button", { name: EVENT_COPY.close }));
    expect(onClose).toHaveBeenCalled();
  });

  it("renders nothing visible without a date", () => {
    render(<DayEventsDialog date={null} events={EVENTS} members={MEMBERS} timeZone="America/Chicago" onOpenEvent={() => {}} onClose={() => {}} />);
    expect(screen.queryByRole("button", { name: /^Dentist/ })).not.toBeInTheDocument();
  });
});
