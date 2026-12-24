import { fireEvent, render, screen, within } from "@testing-library/react";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { dayLabel } from "@/lib/calendar/labels";
import { EVENT_COPY, HOME_COPY } from "@/lib/copy";
import { toAllDayRange } from "@/lib/dates/all-day";
import { localDateTimeToUtc } from "@/lib/dates/zoned";
import { makeEvent, MEMBERS } from "@/lib/events/fixtures";
import type { CalendarEvent } from "@/lib/events/schema";
import { HomeSchedule } from "./home-schedule";

const CHICAGO = "America/Chicago";
const TODAY = "2026-12-04";

function timed(id: string, date: string, title = id): CalendarEvent {
  return makeEvent({
    id,
    title,
    start_time: localDateTimeToUtc(date, "09:00", CHICAGO),
    end_time: localDateTimeToUtc(date, "10:00", CHICAGO),
  });
}

function allDay(id: string, date: string, title = id): CalendarEvent {
  const { startTime, endTime } = toAllDayRange(date, date);
  return makeEvent({ id, title, is_all_day: true, start_time: startTime, end_time: endTime });
}

function show(events: CalendarEvent[]) {
  const onOpenEvent = vi.fn();
  const onAdd = vi.fn();
  render(<HomeSchedule today={TODAY} timeZone={CHICAGO} events={events} members={MEMBERS} onOpenEvent={onOpenEvent} onAdd={onAdd} />);
  return { onOpenEvent, onAdd };
}

const region = (name: string) => screen.getByRole("region", { name });

describe("HomeSchedule", () => {
  it("splits today from the next 7 days", () => {
    show([timed("a", TODAY, "Dentist"), timed("b", "2026-12-05", "Soccer"), timed("c", "2026-12-12", "Too far")]);
    const today = region(HOME_COPY.todayHeading);
    expect(within(today).getByRole("button", { name: /^Dentist,/ })).toBeInTheDocument();
    expect(within(today).queryByRole("button", { name: /^Soccer,/ })).toBeNull();
    const upcoming = region(HOME_COPY.upcomingHeading);
    const tomorrow = within(upcoming).getByRole("heading", { level: 3, name: dayLabel("2026-12-05") }).closest("section") as HTMLElement;
    expect(within(tomorrow).getByRole("button", { name: /^Soccer,/ })).toBeInTheDocument();
    expect(within(upcoming).queryByRole("button", { name: /^Dentist,/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Too far,/ })).toBeNull();
  });

  it("hands the Today heading to the screen as a focus target that adds no Tab stop", () => {
    const headingRef = createRef<HTMLHeadingElement>();
    render(
      <HomeSchedule
        today={TODAY}
        timeZone={CHICAGO}
        events={[timed("a", TODAY, "Dentist")]}
        members={MEMBERS}
        onOpenEvent={vi.fn()}
        onAdd={vi.fn()}
        headingRef={headingRef}
      />,
    );
    const heading = screen.getByRole("heading", { level: 2, name: HOME_COPY.todayHeading });
    expect(headingRef.current).toBe(heading);
    expect(heading).toHaveAttribute("tabindex", "-1");
    expect(screen.getByRole("heading", { level: 2, name: HOME_COPY.upcomingHeading })).not.toHaveAttribute("tabindex");
  });

  it("names the day under the Today heading, in text", () => {
    show([timed("a", TODAY, "Dentist")]);
    expect(within(region(HOME_COPY.todayHeading)).getByText(dayLabel(TODAY))).toBeInTheDocument();
  });

  it("puts all-day events first in today", () => {
    show([timed("a", TODAY, "Dentist"), allDay("b", TODAY, "Holiday")]);
    const rows = within(region(HOME_COPY.todayHeading)).getAllByRole("button");
    expect(rows.map((r) => r.textContent)).toEqual([expect.stringContaining("Holiday"), expect.stringContaining("Dentist")]);
  });

  it("says so when only today is empty", () => {
    show([timed("b", "2026-12-05", "Soccer")]);
    expect(within(region(HOME_COPY.todayHeading)).getByText(HOME_COPY.noEventsToday)).toBeInTheDocument();
    expect(screen.queryByText(HOME_COPY.noEventsUpcoming)).toBeNull();
  });

  it("says so when only the next 7 days are empty", () => {
    show([timed("a", TODAY, "Dentist")]);
    expect(within(region(HOME_COPY.upcomingHeading)).getByText(HOME_COPY.noEventsUpcoming)).toBeInTheDocument();
    expect(screen.queryByText(HOME_COPY.noEventsToday)).toBeNull();
  });

  it("shows one empty state, with a New event button, when both are empty", () => {
    const { onAdd } = show([]);
    expect(screen.getByRole("heading", { name: HOME_COPY.emptyTitle })).toBeInTheDocument();
    expect(screen.getByText(HOME_COPY.emptyBody)).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: HOME_COPY.todayHeading })).toBeNull();
    expect(screen.queryByRole("heading", { name: HOME_COPY.upcomingHeading })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: EVENT_COPY.newEventButton }));
    expect(onAdd).toHaveBeenCalledOnce();
  });

  it("opens an event from its row", () => {
    const { onOpenEvent } = show([timed("a", TODAY, "Dentist")]);
    fireEvent.click(screen.getByRole("button", { name: /^Dentist,/ }));
    expect(onOpenEvent).toHaveBeenCalledWith("a");
  });
});
