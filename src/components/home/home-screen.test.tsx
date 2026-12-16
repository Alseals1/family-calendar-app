import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EVENT_COPY, HOME_COPY } from "@/lib/copy";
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
];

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
  render(<HomeScreen events={events} members={members} userId={ME} membersRow={<p>members row</p>} />);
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
});
