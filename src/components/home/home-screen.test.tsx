import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OverlapDismissalsProvider } from "@/components/calendar/overlap-dismissals";
import { EVENT_COPY, HOME_COPY, OVERLAP_COPY } from "@/lib/copy";
import { localDateTimeToUtc } from "@/lib/dates/zoned";
import { makeEvent, ME, SPOUSE } from "@/lib/events/fixtures";
import type { AssignableMember } from "@/lib/events/members";
import type { CalendarEvent } from "@/lib/events/schema";
import { HomeScreen } from "./home-screen";

const CHICAGO = "America/Chicago";

vi.mock("@/components/events/use-browser-time-zone", () => ({ useBrowserTimeZone: () => "America/Chicago" }));
vi.mock("@/lib/events/actions", () => ({
  createEventAction: vi.fn(),
  updateEventAction: vi.fn(),
  deleteEventAction: vi.fn(),
}));
// FeedAutoRefresh (T23) needs the app router; it has its own tests.
vi.mock("@/components/feeds/feed-auto-refresh", () => ({ FeedAutoRefresh: () => null }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

// Made-up members. The ids are valid UUIDs because the form runs the shared zod schema.
const members: AssignableMember[] = [
  { id: "7d1c2b3a-4e5f-4a6b-8c7d-9e0f1a2b3c4d", user_id: ME, member_name: "Pat", member_type: "adult", calendar_color: "#2563eb" },
  { id: "3f2a1c9e-8b4d-4e6a-9c1f-2d7e5a0b4c18", user_id: SPOUSE, member_name: "Sam", member_type: "adult", calendar_color: "#dc2626" },
  { id: "5b8e6d2c-1f3a-4c7b-9d0e-6a4f2b8c1e37", user_id: null, member_name: "Mia", member_type: "child", calendar_color: "#16a34a" },
];
const MIA = "5b8e6d2c-1f3a-4c7b-9d0e-6a4f2b8c1e37";

function today(id: string, over: Partial<CalendarEvent> = {}): CalendarEvent {
  return makeEvent({
    id,
    start_time: localDateTimeToUtc("2026-12-04", "09:00", CHICAGO),
    end_time: localDateTimeToUtc("2026-12-04", "10:00", CHICAGO),
    ...over,
  });
}

beforeEach(() => {
  // Only the clock: timers stay real so the dialogs and waitFor behave.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-04T18:00:00Z"));
});
afterEach(() => vi.useRealTimers());

function show(events: CalendarEvent[]) {
  render(<HomeScreen events={events} members={members} userId={ME} membersRow={<p>members row</p>} />, {
    wrapper: OverlapDismissalsProvider,
  });
}

describe("HomeScreen", () => {
  it("shows the Home heading, the members row and today's events", () => {
    show([today("a", { title: "Dentist" })]);
    expect(screen.getByRole("heading", { level: 1, name: "Home" })).toBeInTheDocument();
    expect(screen.getByText("members row")).toBeInTheDocument();
    expect(within(screen.getByRole("region", { name: HOME_COPY.todayHeading })).getByRole("button", { name: /^Dentist,/ })).toBeInTheDocument();
  });

  it("never draws another adult's private event, whatever the server sent", () => {
    show([today("a", { title: "Dentist" }), today("b", { title: "Surprise gift", created_by: SPOUSE, visibility: "private" })]);
    expect(screen.queryByText("Surprise gift")).toBeNull();
    expect(screen.queryByRole("button", { name: /^Surprise gift,/ })).toBeNull();
  });

  it("still shows another adult's shared event", () => {
    show([today("a", { title: "Date night", created_by: SPOUSE, visibility: "shared" })]);
    expect(screen.getByRole("button", { name: /^Date night,/ })).toBeInTheDocument();
  });

  it("opens the New event dialog with the start date set to the local today", () => {
    // 18:00 UTC is 12:00 in Chicago: the same day. Also check a late-evening UTC clock, already tomorrow in UTC.
    vi.setSystemTime(new Date("2026-12-05T03:30:00Z"));
    show([]);
    fireEvent.click(screen.getAllByRole("button", { name: EVENT_COPY.newEventButton })[0]);
    const dialog = screen.getByRole("dialog", { name: EVENT_COPY.createTitle });
    expect(within(dialog).getByLabelText(EVENT_COPY.startDateLabel)).toHaveValue("2026-12-04");
  });

  it("opens the details dialog from an event row", () => {
    show([today("a", { title: "Dentist" })]);
    fireEvent.click(screen.getByRole("button", { name: /^Dentist,/ }));
    expect(screen.getByRole("dialog", { name: EVENT_COPY.detailsTitle })).toBeInTheDocument();
  });
  describe("overlap warning (T22)", () => {
    const at = (id: string, from: string, to: string, over: Partial<CalendarEvent> = {}) =>
      today(id, {
        start_time: localDateTimeToUtc("2026-12-04", from, CHICAGO),
        end_time: localDateTimeToUtc("2026-12-04", to, CHICAGO),
        ...over,
      });
    const region = () => screen.queryByRole("region", { name: OVERLAP_COPY.regionLabel });

    it("warns about two visible events that overlap and share a person", () => {
      show([
        at("a", "15:00", "16:00", { title: "Swim lesson", assignedMemberIds: [MIA] }),
        at("b", "15:30", "16:30", { title: "Art class", created_by: SPOUSE, assignedMemberIds: [MIA] }),
      ]);
      const warning = within(region()!);
      expect(warning.getByRole("button", { name: "Swim lesson" })).toBeInTheDocument();
      expect(warning.getByRole("button", { name: "Art class" })).toBeInTheDocument();
      expect(warning.getByText("For Mia")).toBeInTheDocument();
    });

    it("shows nothing when the events do not overlap", () => {
      show([at("a", "15:00", "16:00", { assignedMemberIds: [MIA] }), at("b", "16:00", "17:00", { assignedMemberIds: [MIA] })]);
      expect(region()).toBeNull();
    });

    it("never warns about, or names, another adult's private event the server leaked (criterion 7)", () => {
      show([
        at("a", "15:00", "16:00", { title: "B event", created_by: ME, assignedMemberIds: [MIA] }),
        at("b", "15:30", "16:30", { title: "Secret A", created_by: SPOUSE, visibility: "private", assignedMemberIds: [MIA] }),
      ]);
      expect(region()).toBeNull();
      expect(screen.queryByText("Secret A")).toBeNull();
    });

    it("moves focus to the Today heading when the only warning is dismissed", () => {
      show([
        at("a", "15:00", "16:00", { title: "Swim lesson", assignedMemberIds: [MIA] }),
        at("b", "15:30", "16:30", { title: "Art class", assignedMemberIds: [MIA] }),
      ]);
      fireEvent.click(within(region()!).getByRole("button", { name: /^Dismiss/ }));
      expect(screen.getByRole("heading", { level: 2, name: HOME_COPY.todayHeading })).toHaveFocus();
    });

    it("opens the details dialog from a title in the warning", () => {
      show([
        at("a", "15:00", "16:00", { title: "Swim lesson", assignedMemberIds: [MIA] }),
        at("b", "15:30", "16:30", { title: "Art class", assignedMemberIds: [MIA] }),
      ]);
      fireEvent.click(within(region()!).getByRole("button", { name: "Art class" }));
      expect(screen.getByRole("dialog", { name: EVENT_COPY.detailsTitle })).toBeInTheDocument();
    });

    it("previews the clash that has not ended, not this morning's (#136)", () => {
      show([
        at("a", "08:00", "09:00", { title: "Early swim", assignedMemberIds: [MIA] }),
        at("b", "08:30", "09:30", { title: "Early art", assignedMemberIds: [MIA] }),
        at("c", "15:00", "16:00", { title: "Swim lesson", assignedMemberIds: [MIA] }),
        at("d", "15:30", "16:30", { title: "Art class", assignedMemberIds: [MIA] }),
      ]);
      const warning = within(region()!);
      expect(warning.getByRole("heading", { level: 2, name: "2 overlaps" })).toBeInTheDocument();
      expect(warning.getByRole("button", { name: "Swim lesson" })).toBeInTheDocument();
      expect(warning.queryByRole("button", { name: "Early swim" })).toBeNull();
    });
  });
});
