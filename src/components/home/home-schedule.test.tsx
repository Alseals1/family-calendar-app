import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { dayTag } from "@/lib/calendar/labels";
import { EVENT_COPY, HOME_COPY } from "@/lib/copy";
import { toAllDayRange } from "@/lib/dates/all-day";
import { localDateTimeToUtc } from "@/lib/dates/zoned";
import { makeEvent, ME, SPOUSE } from "@/lib/events/fixtures";
import type { AssignableMember } from "@/lib/events/members";
import type { CalendarEvent } from "@/lib/events/schema";
import { HomeSchedule } from "./home-schedule";

const CHICAGO = "America/Chicago";
const TODAY = "2026-12-09";

const members: AssignableMember[] = [
  { id: "m-me", user_id: ME, member_name: "Pat", member_type: "adult", calendar_color: "#2563eb" },
  { id: "m-spouse", user_id: SPOUSE, member_name: "Sam", member_type: "adult", calendar_color: "#dc2626" },
  { id: "m-mia", user_id: null, member_name: "Mia", member_type: "child", calendar_color: "#9333ea" },
];

function timed(id: string, date: string, title = id, start = "09:00", over: Partial<CalendarEvent> = {}): CalendarEvent {
  return makeEvent({
    id,
    title,
    start_time: localDateTimeToUtc(date, start, CHICAGO),
    end_time: localDateTimeToUtc(date, `${start.slice(0, 2)}:59`, CHICAGO),
    ...over,
  });
}

function allDay(id: string, date: string, title = id): CalendarEvent {
  const { startTime, endTime } = toAllDayRange(date, date);
  return makeEvent({ id, title, is_all_day: true, start_time: startTime, end_time: endTime });
}

function show(events: CalendarEvent[], { time = "11:00", selected = null }: { time?: string; selected?: string | null } = {}) {
  const onOpenEvent = vi.fn();
  render(
    <HomeSchedule
      today={TODAY}
      now={new Date(localDateTimeToUtc(TODAY, time, CHICAGO))}
      timeZone={CHICAGO}
      events={events}
      members={members}
      selected={selected}
      onOpenEvent={onOpenEvent}
    />,
  );
  return { onOpenEvent };
}

const todayRegion = () => screen.getByRole("region", { name: /^Today/ });
const upcomingRegion = () => screen.getByRole("region", { name: HOME_COPY.upcomingHeading });

describe("HomeSchedule", () => {
  it("splits today from the next 7 days", () => {
    show([timed("a", TODAY, "Dentist"), timed("b", "2026-12-10", "Soccer"), timed("c", "2026-12-17", "Too far")]);
    expect(within(todayRegion()).getByRole("button", { name: /^Dentist,/ })).toBeInTheDocument();
    expect(within(todayRegion()).queryByRole("button", { name: /^Soccer,/ })).toBeNull();
    const tomorrow = within(upcomingRegion()).getByRole("heading", { level: 3, name: dayTag("2026-12-10") }).closest("section") as HTMLElement;
    expect(within(tomorrow).getByRole("button", { name: /^Soccer,/ })).toBeInTheDocument();
    expect(within(upcomingRegion()).queryByRole("button", { name: /^Dentist,/ })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Too far,/ })).toBeNull();
  });

  it("titles Today with the count of today's events, leaving out cancelled ones", () => {
    show([timed("a", TODAY, "Dentist"), timed("b", TODAY, "Called off", "10:00", { isCancelled: true }), timed("c", TODAY, "Gym", "15:00")]);
    expect(within(todayRegion()).getByRole("heading", { level: 2 })).toHaveTextContent(HOME_COPY.todayTitle(2));
  });

  it("groups the next 7 days by day, under a day tag, and leaves out empty days", () => {
    show([timed("a", "2026-12-10", "Soccer"), timed("b", "2026-12-12", "Swim")]);
    const tags = within(upcomingRegion()).getAllByRole("heading", { level: 3 }).map((h) => h.textContent);
    expect(tags).toEqual([dayTag("2026-12-10"), dayTag("2026-12-12")]);
  });

  it("puts all-day events first in today", () => {
    show([timed("a", TODAY, "Dentist"), allDay("b", TODAY, "Holiday")]);
    const rows = within(todayRegion()).getAllByRole("button");
    expect(rows.map((r) => r.getAttribute("aria-label"))).toEqual([expect.stringMatching(/^Holiday,/), expect.stringMatching(/^Dentist,/)]);
  });

  describe("the now line", () => {
    it("sits between an event that has started and one that has not", () => {
      show([timed("a", TODAY, "Standup", "09:00"), timed("b", TODAY, "Lunch", "13:00")], { time: "12:00" });
      const items = within(todayRegion()).getAllByRole("listitem");
      expect(items).toHaveLength(3);
      expect(items[0]).toHaveTextContent("Standup");
      expect(items[1]).toHaveTextContent("Now, 12:00 PM");
      expect(items[2]).toHaveTextContent("Lunch");
    });

    it("sits first when nothing has started, and does not show when there is nothing today", () => {
      show([timed("a", TODAY, "Lunch", "13:00")], { time: "08:00" });
      expect(within(todayRegion()).getAllByRole("listitem")[0]).toHaveTextContent("Now, 8:00 AM");
    });

    it("is absent when today has no events", () => {
      show([timed("b", "2026-12-10", "Soccer")]);
      expect(screen.queryByText(/^Now, /)).toBeNull();
    });
  });

  describe("empty states", () => {
    it("says so when only today is empty", () => {
      show([timed("b", "2026-12-10", "Soccer")]);
      expect(within(todayRegion()).getByText(HOME_COPY.noEventsToday)).toBeInTheDocument();
      expect(screen.queryByText(HOME_COPY.noEventsUpcoming)).toBeNull();
    });

    it("says so when only the next 7 days are empty", () => {
      show([timed("a", TODAY, "Dentist", "13:00")]);
      expect(within(upcomingRegion()).getByText(HOME_COPY.noEventsUpcoming)).toBeInTheDocument();
      expect(screen.queryByText(HOME_COPY.noEventsToday)).toBeNull();
    });

    it("shows Nothing else today after the now line once every event today has started, with the next day's tag", () => {
      show([timed("a", TODAY, "Standup", "09:00"), timed("b", "2026-12-11", "Swim")], { time: "12:00" });
      const today = todayRegion();
      expect(within(today).getByText(HOME_COPY.nothingElseToday)).toBeInTheDocument();
      expect(within(today).getByText(dayTag("2026-12-11"))).toBeInTheDocument();
    });

    it("shows Nothing else today without a tag when the next 7 days are empty", () => {
      show([timed("a", TODAY, "Standup", "09:00")], { time: "12:00" });
      expect(within(todayRegion()).getByText(HOME_COPY.nothingElseToday)).toBeInTheDocument();
    });

    it("does not show Nothing else today while an event is still to come", () => {
      show([timed("a", TODAY, "Lunch", "13:00")], { time: "12:00" });
      expect(screen.queryByText(HOME_COPY.nothingElseToday)).toBeNull();
    });

    it("shows one empty state, with no New event button, when both are empty", () => {
      show([]);
      expect(screen.getByRole("heading", { name: HOME_COPY.emptyTitle })).toBeInTheDocument();
      expect(screen.getByText(HOME_COPY.emptyBody)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: EVENT_COPY.newEventButton })).toBeNull();
      expect(screen.queryByRole("heading", { name: HOME_COPY.upcomingHeading })).toBeNull();
    });
  });

  describe("highlight", () => {
    const events = [
      timed("a", TODAY, "Swim", "13:00", { visibility: "family", calendar_type: "family", assignedMemberIds: ["m-mia"] }),
      timed("b", TODAY, "Dentist", "14:00"),
      timed("c", "2026-12-10", "Soccer", "09:00", { visibility: "family", calendar_type: "family", assignedMemberIds: ["m-mia"] }),
      timed("d", "2026-12-10", "Dance", "10:00"),
    ];
    const emphasis = (title: string) => screen.getByRole("button", { name: new RegExp(`^${title},`) }).getAttribute("data-emphasis");

    it("marks the selected person's rows in both lists and mutes the rest", () => {
      show(events, { selected: "m-mia" });
      expect(["Swim", "Soccer"].map(emphasis)).toEqual(["selected", "selected"]);
      expect(["Dentist", "Dance"].map(emphasis)).toEqual(["muted", "muted"]);
    });

    it("marks no row while nothing is selected", () => {
      show(events);
      expect(["Swim", "Dentist", "Soccer", "Dance"].map(emphasis)).toEqual(["none", "none", "none", "none"]);
    });
  });

  it("opens an event from its row", () => {
    const { onOpenEvent } = show([timed("a", TODAY, "Dentist")]);
    fireEvent.click(screen.getByRole("button", { name: /^Dentist,/ }));
    expect(onOpenEvent).toHaveBeenCalledWith("a");
  });
});
