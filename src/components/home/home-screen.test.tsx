import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { dayTag } from "@/lib/calendar/labels";
import { EVENT_COPY, HOME_COPY } from "@/lib/copy";
import { localDateTimeToUtc } from "@/lib/dates/zoned";
import { makeEvent, ME, SPOUSE } from "@/lib/events/fixtures";
import type { AssignableMember } from "@/lib/events/members";
import type { CalendarEvent } from "@/lib/events/schema";
import { HomeScreen } from "./home-screen";

const CHICAGO = "America/Chicago";
const TODAY = "2026-12-09";

vi.mock("@/components/events/use-browser-time-zone", () => ({ useBrowserTimeZone: () => "America/Chicago" }));
vi.mock("@/lib/events/actions", () => ({
  createEventAction: vi.fn(),
  updateEventAction: vi.fn(),
  deleteEventAction: vi.fn(),
}));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

// Made-up members. The ids are valid UUIDs because the form runs the shared zod schema.
const PAT = "7d1c2b3a-4e5f-4a6b-8c7d-9e0f1a2b3c4d";
const SAM = "3f2a1c9e-8b4d-4e6a-9c1f-2d7e5a0b4c18";
const MIA = "9a8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d";
const members: AssignableMember[] = [
  { id: PAT, user_id: ME, member_name: "Pat", member_type: "adult", calendar_color: "#2563eb" },
  { id: SAM, user_id: SPOUSE, member_name: "Sam", member_type: "adult", calendar_color: "#dc2626" },
  { id: MIA, user_id: null, member_name: "Mia", member_type: "child", calendar_color: "#9333ea" },
];

function at(id: string, date: string, time: string, over: Partial<CalendarEvent> = {}): CalendarEvent {
  return makeEvent({
    id,
    start_time: localDateTimeToUtc(date, time, CHICAGO),
    end_time: localDateTimeToUtc(date, `${time.slice(0, 2)}:59`, CHICAGO),
    ...over,
  });
}
const today = (id: string, over: Partial<CalendarEvent> = {}) => at(id, TODAY, "13:00", over);
const forMia: Partial<CalendarEvent> = { visibility: "family", calendar_type: "family", assignedMemberIds: [MIA] };

beforeEach(() => {
  // Only the clock: timers stay real so the dialogs and waitFor behave. 18:00 UTC is 12:00 in Chicago.
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-09T18:00:00Z"));
});
afterEach(() => vi.useRealTimers());

function show(events: CalendarEvent[]) {
  render(<HomeScreen events={events} members={members} userId={ME} />);
}

const pulse = () => screen.getByRole("region", { name: HOME_COPY.membersHeading });
const column = (name: string) => within(pulse()).getByRole("button", { name: new RegExp(`^${name},`) });
const row = (title: string) => screen.getByRole("button", { name: new RegExp(`^${title},`) });

describe("HomeScreen", () => {
  it("shows the date header, the week tag and the Home heading", () => {
    show([]);
    const heading = screen.getByRole("heading", { level: 1 });
    expect(heading).toHaveAccessibleName(/^Home/);
    expect(heading).toHaveTextContent(dayTag(TODAY));
    expect(screen.getByText("W50")).toBeInTheDocument();
  });

  it("shows today's events in the Today region", () => {
    show([today("a", { title: "Dentist" })]);
    expect(within(screen.getByRole("region", { name: /^Today/ })).getByRole("button", { name: /^Dentist,/ })).toBeInTheDocument();
  });

  describe("the Pulse bar", () => {
    it("counts today's events for each person, and Family", () => {
      show([today("a", { title: "Swim", ...forMia }), today("b", { title: "Bins", visibility: "family", calendar_type: "family" }), today("c", { title: "Dentist" })]);
      expect(column("Pat")).toHaveAccessibleName("Pat, you, 1 event today");
      expect(column("Mia")).toHaveAccessibleName("Mia, 1 event today");
      expect(column("Sam")).toHaveAccessibleName("Sam, 0 events today");
      expect(column("Family")).toHaveAccessibleName("Family, 1 event today");
    });

    it("shows You on the viewer's column only", () => {
      show([]);
      expect(within(pulse()).getAllByText(HOME_COPY.pulseYou)).toHaveLength(1);
      expect(within(column("Pat")).getByText(HOME_COPY.pulseYou)).toBeInTheDocument();
    });

    it("shows Show all only while a person is selected", () => {
      show([]);
      expect(screen.queryByRole("button", { name: HOME_COPY.showAll })).toBeNull();
      fireEvent.click(column("Mia"));
      expect(screen.getByRole("button", { name: HOME_COPY.showAll })).toBeInTheDocument();
    });

    it("highlights the selected person's rows and mutes the others, in both lists", () => {
      show([
        today("a", { title: "Swim", ...forMia }),
        today("b", { title: "Dentist" }),
        at("c", "2026-12-10", "09:00", { title: "Soccer", ...forMia }),
        at("d", "2026-12-10", "10:00", { title: "Dance" }),
      ]);
      fireEvent.click(column("Mia"));
      expect(column("Mia")).toHaveAttribute("aria-pressed", "true");
      expect(["Swim", "Soccer"].map((t) => row(t).getAttribute("data-emphasis"))).toEqual(["selected", "selected"]);
      expect(["Dentist", "Dance"].map((t) => row(t).getAttribute("data-emphasis"))).toEqual(["muted", "muted"]);
    });

    it("clears the selection on a second press, and on Show all, which returns focus to the column", () => {
      show([today("a", { title: "Swim", ...forMia }), today("b", { title: "Dentist" })]);
      fireEvent.click(column("Mia"));
      fireEvent.click(column("Mia"));
      expect(column("Mia")).toHaveAttribute("aria-pressed", "false");
      expect(row("Dentist")).toHaveAttribute("data-emphasis", "none");

      fireEvent.click(column("Mia"));
      fireEvent.click(screen.getByRole("button", { name: HOME_COPY.showAll }));
      expect(column("Mia")).toHaveAttribute("aria-pressed", "false");
      expect(screen.queryByRole("button", { name: HOME_COPY.showAll })).toBeNull();
      expect(column("Mia")).toHaveFocus();
    });
  });

  describe("privacy (PRD section 4)", () => {
    const leaked = [
      today("x", { title: "Surprise gift", created_by: SPOUSE, visibility: "private" }),
      today("y", { title: "Secret swim", created_by: SPOUSE, visibility: "private", assignedMemberIds: [MIA] }),
    ];

    it("never draws another adult's private event as a row, whatever the server sent", () => {
      show([today("a", { title: "Dentist" }), ...leaked]);
      expect(screen.queryByText("Surprise gift")).toBeNull();
      expect(screen.queryByText("Secret swim")).toBeNull();
      expect(screen.queryByRole("button", { name: /^Surprise gift,/ })).toBeNull();
    });

    it("never adds another adult's private event to any Pulse count, or to the Today count", () => {
      // One shared event of Sam's, to keep the Today list on screen.
      show([today("a", { title: "Date night", created_by: SPOUSE, visibility: "shared" }), ...leaked]);
      expect(column("Pat")).toHaveAccessibleName("Pat, you, 0 events today");
      expect(column("Sam")).toHaveAccessibleName("Sam, 1 event today");
      expect(column("Mia")).toHaveAccessibleName("Mia, 0 events today");
      expect(column("Family")).toHaveAccessibleName("Family, 0 events today");
      expect(screen.getByRole("region", { name: /^Today/ })).toHaveTextContent(HOME_COPY.todayTitle(1));
    });

    it("shows the empty state, and counts nothing, when the only events are another adult's private ones", () => {
      show(leaked);
      expect(screen.getByRole("heading", { name: HOME_COPY.emptyTitle })).toBeInTheDocument();
      for (const name of ["Pat", "Sam", "Mia", "Family"]) expect(column(name)).toHaveAccessibleName(/, 0 events today$/);
    });

    it("still shows another adult's shared event, and counts it for them", () => {
      show([today("a", { title: "Date night", created_by: SPOUSE, visibility: "shared" })]);
      expect(row("Date night")).toBeInTheDocument();
      expect(column("Sam")).toHaveAccessibleName("Sam, 1 event today");
    });

    it("draws the viewer's own private event with the hatch, and counts it for the viewer", () => {
      show([today("a", { title: "Therapy", visibility: "private" })]);
      expect(row("Therapy")).toHaveAttribute("data-visibility", "private");
      expect(column("Pat")).toHaveAccessibleName("Pat, you, 1 event today");
    });
  });

  describe("New event", () => {
    it("has exactly one New event button, the pill", () => {
      show([]);
      expect(screen.getAllByRole("button", { name: EVENT_COPY.newEventButton })).toHaveLength(1);
    });

    it("opens the dialog with the start date set to the local today", () => {
      // 03:30 UTC on the 10th is still the 9th, 21:30, in Chicago.
      vi.setSystemTime(new Date("2026-12-10T03:30:00Z"));
      show([]);
      fireEvent.click(screen.getByRole("button", { name: EVENT_COPY.newEventButton }));
      const dialog = screen.getByRole("dialog", { name: EVENT_COPY.createTitle });
      expect(within(dialog).getByLabelText(EVENT_COPY.startDateLabel)).toHaveValue(TODAY);
    });
  });

  it("opens the details dialog from an event row", () => {
    show([today("a", { title: "Dentist" })]);
    fireEvent.click(row("Dentist"));
    expect(screen.getByRole("dialog", { name: EVENT_COPY.detailsTitle })).toBeInTheDocument();
  });
});

describe("HomeScreen over time", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-09T18:00:00Z")); // 12:00 in Chicago
  });

  it("puts the now line between a started and an upcoming event, and moves it past the next start", () => {
    show([at("a", TODAY, "09:00", { title: "Standup" }), at("b", TODAY, "12:30", { title: "Lunch" })]);
    const items = () => within(screen.getByRole("region", { name: /^Today/ })).getAllByRole("listitem");
    expect(items().map((li) => li.textContent)).toEqual([expect.stringContaining("Standup"), expect.stringContaining("Now, 12:00 PM"), expect.stringContaining("Lunch")]);

    act(() => void vi.advanceTimersByTime(31 * 60_000)); // 12:31
    expect(items().map((li) => li.textContent)).toEqual([expect.stringContaining("Standup"), expect.stringContaining("Lunch"), expect.stringContaining("Now, 12:31 PM"), expect.stringContaining(HOME_COPY.nothingElseToday)]);
  });

  it("shows Nothing else today once every event today has started", () => {
    show([at("a", TODAY, "09:00", { title: "Standup" })]);
    expect(screen.getByText(HOME_COPY.nothingElseToday)).toBeInTheDocument();
  });

  it("rolls over at local midnight: today's date moves on", () => {
    vi.setSystemTime(new Date("2026-12-10T05:59:30Z")); // 23:59:30 on Dec 9 in Chicago
    show([]);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(dayTag(TODAY));
    act(() => void vi.advanceTimersByTime(60_000));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(dayTag("2026-12-10"));
  });
});
