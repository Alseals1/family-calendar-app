import { fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Overlap } from "@/lib/calendar/overlaps";
import { OVERLAP_COPY } from "@/lib/copy";
import { localDateTimeToUtc } from "@/lib/dates/zoned";
import { makeEvent, ME, SPOUSE } from "@/lib/events/fixtures";
import type { AssignableMember } from "@/lib/events/members";
import type { CalendarEvent } from "@/lib/events/schema";
import { OverlapDismissalsProvider } from "./overlap-dismissals";
import { OverlapNotice } from "./overlap-notice";

const TZ = "America/Chicago";

// Made-up members.
const members: AssignableMember[] = [
  { id: "m-me", user_id: ME, member_name: "Pat", member_type: "adult", calendar_color: "#2563eb" },
  { id: "m-spouse", user_id: SPOUSE, member_name: "Sam", member_type: "adult", calendar_color: "#dc2626" },
  { id: "m-kid1", user_id: null, member_name: "Mia", member_type: "child", calendar_color: "#16a34a" },
];

function event(id: string, title: string, from: string, to: string): CalendarEvent {
  return makeEvent({
    id,
    title,
    start_time: localDateTimeToUtc("2026-12-04", from, TZ),
    end_time: localDateTimeToUtc("2026-12-04", to, TZ),
  });
}

function pair(a: CalendarEvent, b: CalendarEvent, memberIds: string[]): Overlap {
  return { key: `${a.key}|${b.key}`, first: a, second: b, start: b.start_time, end: a.end_time, memberIds };
}

const swim = event("swim", "Swim lesson", "15:00", "16:00");
const art = event("art", "Art class", "15:30", "16:30");
const piano = event("piano", "Piano", "17:00", "18:00");
const recital = event("recital", "Recital", "17:30", "18:30");
const first = pair(swim, art, ["m-kid1"]);
const second = pair(piano, recital, ["m-kid1", "m-spouse"]);

function show(overlaps: Overlap[], onOpenEvent = vi.fn()) {
  const view = render(<OverlapNotice overlaps={overlaps} members={members} timeZone={TZ} onOpenEvent={onOpenEvent} />, {
    wrapper: OverlapDismissalsProvider,
  });
  return { ...view, onOpenEvent };
}

// Noon in Chicago on the fixtures' day, so no clash has ended yet. Only the clock: timers stay real.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-04T18:00:00Z"));
});
afterEach(() => vi.useRealTimers());

describe("OverlapNotice", () => {
  it("renders nothing when there are no overlaps", () => {
    const { container } = show([]);
    expect(container).toBeEmptyDOMElement();
  });

  it("names both events, the overlap time and the shared person", () => {
    show([first]);
    const region = screen.getByRole("region", { name: OVERLAP_COPY.regionLabel });
    expect(within(region).getByRole("heading", { level: 2, name: "1 overlap" })).toBeInTheDocument();
    expect(within(region).getByRole("button", { name: "Swim lesson" })).toBeInTheDocument();
    expect(within(region).getByRole("button", { name: "Art class" })).toBeInTheDocument();
    expect(within(region).getByText(/Fri, Dec 4 · 3:30 PM – 4:00 PM/)).toBeInTheDocument();
    expect(within(region).getByText("For Mia")).toBeInTheDocument();
  });

  it("joins several shared people", () => {
    show([second]);
    expect(screen.getByText("For Mia and Sam")).toBeInTheDocument();
  });

  it("counts the overlaps in the heading", () => {
    show([first, second]);
    expect(screen.getByRole("heading", { level: 2, name: "2 overlaps" })).toBeInTheDocument();
    // Collapsed: the count is the total, and one row shows (#136).
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
  });

  it("opens an event from its title", () => {
    const { onOpenEvent } = show([first]);
    fireEvent.click(screen.getByRole("button", { name: "Art class" }));
    expect(onOpenEvent).toHaveBeenCalledWith("art");
    fireEvent.click(screen.getByRole("button", { name: "Swim lesson" }));
    expect(onOpenEvent).toHaveBeenLastCalledWith("swim");
  });

  it("keeps a short title a 44 px touch target in both directions", () => {
    const shortA = event("a", "Gym", "15:00", "16:00");
    const shortB = event("b", "PT", "15:30", "16:30");
    show([pair(shortA, shortB, ["m-kid1"])]);
    for (const name of ["Gym", "PT"]) {
      const button = screen.getByRole("button", { name });
      expect(button).toHaveClass("min-h-11", "min-w-11");
    }
  });

  it("left-aligns a title, short or wrapped, with the lines below it", () => {
    show([first]);
    expect(screen.getByRole("button", { name: "Swim lesson" })).toHaveClass("justify-start", "text-left");
  });

  it("lets a long unbroken title wrap inside its button", () => {
    const link = event("link", `https://example.com/${"a".repeat(120)}`, "15:00", "16:00");
    show([pair(link, art, ["m-kid1"])]);
    expect(screen.getByText(link.title)).toHaveClass("min-w-0", "break-words");
  });

  it("dismisses only that pair", () => {
    show([first, second]);
    const dismiss = screen.getByRole("button", { name: OVERLAP_COPY.dismissLabel("Swim lesson", "Art class") });
    fireEvent.click(dismiss);
    expect(screen.queryByRole("button", { name: "Swim lesson" })).toBeNull();
    expect(screen.getByRole("button", { name: "Piano" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "1 overlap" })).toBeInTheDocument();
  });

  it("shows a dismissed pair again when the two events now clash at a different time", () => {
    const view = show([first]);
    fireEvent.click(screen.getByRole("button", { name: /^Dismiss/ }));
    const rerender = (overlap: Overlap) =>
      view.rerender(<OverlapNotice overlaps={[overlap]} members={members} timeZone={TZ} onOpenEvent={view.onOpenEvent} />);

    // The same events at the same time (a fresh list from the server) stay dismissed.
    rerender({ ...first });
    expect(screen.queryByRole("region", { name: OVERLAP_COPY.regionLabel })).toBeNull();

    // A later start, an earlier end, or both moved to another day is a new warning.
    const movedStart = { ...first, start: localDateTimeToUtc("2026-12-04", "15:45", TZ) };
    rerender(movedStart);
    expect(screen.getByRole("button", { name: "Swim lesson" })).toBeInTheDocument();
    rerender({ ...first, end: localDateTimeToUtc("2026-12-04", "15:45", TZ) });
    expect(screen.getByRole("button", { name: "Swim lesson" })).toBeInTheDocument();

    // Moving back to the dismissed clash hides it again.
    rerender(first);
    expect(screen.queryByRole("region", { name: OVERLAP_COPY.regionLabel })).toBeNull();
  });

  it("removes the whole region once the last pair is dismissed", () => {
    const { container } = show([first]);
    fireEvent.click(screen.getByRole("button", { name: /^Dismiss/ }));
    expect(container).toBeEmptyDOMElement();
  });

  it("starts the Dismiss accessible name with its visible word (WCAG 2.5.3)", () => {
    show([first]);
    const button = screen.getByRole("button", { name: /^Dismiss/ });
    expect(button).toHaveTextContent(OVERLAP_COPY.dismiss);
    expect(button).toHaveAccessibleName("Dismiss overlap of Swim lesson and Art class");
  });

  it("keeps a pair dismissed when the notice is mounted again, as on a move between Home and Calendar", () => {
    const notice = (mounted: boolean) =>
      mounted ? <OverlapNotice overlaps={[first]} members={members} timeZone={TZ} onOpenEvent={vi.fn()} /> : null;
    const view = render(notice(true), { wrapper: OverlapDismissalsProvider });
    fireEvent.click(screen.getByRole("button", { name: /^Dismiss/ }));

    view.rerender(notice(false));
    view.rerender(notice(true));
    expect(screen.queryByRole("region", { name: OVERLAP_COPY.regionLabel })).toBeNull();
  });

  it("brings a dismissed pair back when it is rendered again from scratch (a reload)", () => {
    const view = show([first]);
    fireEvent.click(screen.getByRole("button", { name: /^Dismiss/ }));
    view.unmount();
    show([first]);
    expect(screen.getByRole("button", { name: "Swim lesson" })).toBeInTheDocument();
  });
});

const flute = event("flute", "Flute", "19:00", "20:00");
const chess = event("chess", "Chess", "19:30", "20:30");
const third = pair(flute, chess, ["m-kid1"]);

describe("OverlapNotice with several overlaps (#136)", () => {
  const toggle = () => screen.getByRole("button", { name: /^Show (all|fewer)/ });
  const rows = () => screen.getAllByRole("listitem");
  const dismiss = (a: string, b: string) =>
    fireEvent.click(screen.getByRole("button", { name: OVERLAP_COPY.dismissLabel(a, b) }));
  const heading = (name: string) => screen.getByRole("heading", { level: 2, name });

  it("has no toggle for a single overlap", () => {
    show([first]);
    expect(rows()).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /^Show/ })).toBeNull();
  });

  it("starts collapsed to one row, with a named toggle that controls the list", () => {
    show([first, second]);
    expect(rows()).toHaveLength(1);
    expect(within(rows()[0]).getByRole("button", { name: "Swim lesson" })).toBeInTheDocument();
    const button = toggle();
    expect(button).toHaveAccessibleName("Show all 2 overlaps");
    expect(button).toHaveTextContent(OVERLAP_COPY.showAll);
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).toHaveAttribute("aria-controls", screen.getByRole("list").id);
  });

  it("shows every overlap in start order and back again, keeping focus on the same toggle", () => {
    show([first, second]);
    const button = toggle();
    button.focus();

    fireEvent.click(button);
    expect(rows()).toHaveLength(2);
    expect(within(rows()[0]).getByRole("button", { name: "Swim lesson" })).toBeInTheDocument();
    expect(within(rows()[1]).getByRole("button", { name: "Piano" })).toBeInTheDocument();
    expect(toggle()).toBe(button);
    expect(button).toHaveFocus();
    expect(button).toHaveAccessibleName(OVERLAP_COPY.showFewerLabel);
    expect(button).toHaveTextContent(OVERLAP_COPY.showFewer);
    expect(button).toHaveAttribute("aria-expanded", "true");

    fireEvent.click(button);
    expect(rows()).toHaveLength(1);
    expect(toggle()).toBe(button);
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute("aria-expanded", "false");
  });

  it("brings in the next overlap when the row is dismissed while collapsed", () => {
    show([first, second, third]);
    dismiss("Swim lesson", "Art class");
    expect(heading("2 overlaps")).toBeInTheDocument();
    expect(rows()).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Piano" })).toBeInTheDocument();
  });

  it("stays expanded after a Dismiss, and drops the toggle when one is left", () => {
    show([first, second, third]);
    fireEvent.click(toggle());
    dismiss("Swim lesson", "Art class");
    expect(rows()).toHaveLength(2);
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    dismiss("Piano", "Recital");
    expect(rows()).toHaveLength(1);
    expect(screen.queryByRole("button", { name: /^Show/ })).toBeNull();
  });

  it("previews the soonest overlap that has not ended", () => {
    // 4:30 PM in Chicago: the first clash ended at 4:00.
    vi.setSystemTime(new Date("2026-12-04T22:30:00Z"));
    show([first, second]);
    expect(rows()).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Piano" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Swim lesson" })).toBeNull();
  });

  it("starts collapsed again when mounted again", () => {
    const view = show([first, second]);
    fireEvent.click(toggle());
    view.unmount();
    show([first, second]);
    expect(rows()).toHaveLength(1);
    expect(toggle()).toHaveAttribute("aria-expanded", "false");
  });

  it("keeps the toggle a 44 px target", () => {
    show([first, second]);
    expect(toggle()).toHaveClass("min-h-11");
  });
});
