import { fireEvent, render, screen, within } from "@testing-library/react";
import { useRef } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Overlap } from "@/lib/calendar/overlaps";
import { OVERLAP_COPY } from "@/lib/copy";
import { localDateTimeToUtc } from "@/lib/dates/zoned";
import { formatOverlapWhen } from "@/lib/events/format";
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

function event(id: string, title: string, from: string, to: string, date = "2026-12-04"): CalendarEvent {
  return makeEvent({
    id,
    title,
    start_time: localDateTimeToUtc(date, from, TZ),
    end_time: localDateTimeToUtc(date, to, TZ),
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
const chess = event("chess", "Chess", "19:00", "20:00");
const choir = event("choir", "Choir", "19:30", "20:30");
const third = pair(chess, choir, ["m-kid1"]);

const whenOf = (overlap: Overlap) => formatOverlapWhen(overlap.start, overlap.end, TZ);
const nameOf = (overlap: Overlap) => OVERLAP_COPY.dismissLabel(overlap.first.title, overlap.second.title, whenOf(overlap));
const dismissButton = (overlap: Overlap) => screen.getByRole("button", { name: nameOf(overlap) });

/** The notice beside a stand-in for the screen's schedule heading, which takes focus after the last one. */
function Screen({ overlaps, onOpenEvent }: { overlaps: Overlap[]; onOpenEvent: (eventKey: string) => void }) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  return (
    <>
      <OverlapNotice overlaps={overlaps} members={members} timeZone={TZ} onOpenEvent={onOpenEvent} headingRef={headingRef} />
      <h2 ref={headingRef} tabIndex={-1}>
        Schedule
      </h2>
    </>
  );
}

function show(overlaps: Overlap[], onOpenEvent = vi.fn()) {
  const view = render(<Screen overlaps={overlaps} onOpenEvent={onOpenEvent} />, { wrapper: OverlapDismissalsProvider });
  return { ...view, onOpenEvent };
}

// Noon in Chicago on the fixtures' day, so no clash has ended yet. Only the clock: timers stay real.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-04T18:00:00Z"));
});
afterEach(() => vi.useRealTimers());

const showAllRows = () => fireEvent.click(screen.getByRole("button", { name: /^Show all/ }));
const queryRegion = () => screen.queryByRole("region", { name: OVERLAP_COPY.regionLabel });

describe("OverlapNotice", () => {
  it("renders nothing when there are no overlaps", () => {
    show([]);
    expect(queryRegion()).toBeNull();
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
    showAllRows();
    fireEvent.click(dismissButton(first));
    expect(screen.queryByRole("button", { name: "Swim lesson" })).toBeNull();
    expect(screen.getByRole("button", { name: "Piano" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 2, name: "1 overlap" })).toBeInTheDocument();
  });

  it("shows a dismissed pair again when the two events now clash at a different time", () => {
    const view = show([first]);
    fireEvent.click(screen.getByRole("button", { name: /^Dismiss/ }));
    const rerender = (overlap: Overlap) => view.rerender(<Screen overlaps={[overlap]} onOpenEvent={view.onOpenEvent} />);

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
    show([first]);
    fireEvent.click(screen.getByRole("button", { name: /^Dismiss/ }));
    expect(queryRegion()).toBeNull();
  });

  it("starts the Dismiss accessible name with its visible word (WCAG 2.5.3)", () => {
    show([first]);
    const button = screen.getByRole("button", { name: /^Dismiss/ });
    expect(button).toHaveTextContent(OVERLAP_COPY.dismiss);
    expect(button).toHaveAccessibleName("Dismiss overlap of Swim lesson and Art class, Fri, Dec 4 · 3:30 PM – 4:00 PM");
  });

  it("tells the repeats of one clash apart by their date and time", () => {
    const later = pair(
      event("swim-2", "Swim lesson", "15:00", "16:00", "2026-12-11"),
      event("art-2", "Art class", "15:30", "16:30", "2026-12-11"),
      ["m-kid1"],
    );
    show([first, later]);
    showAllRows();
    const names = screen.getAllByRole("button", { name: /^Dismiss/ }).map((button) => button.getAttribute("aria-label"));
    expect(new Set(names).size).toBe(2);
    expect(names[0]).toContain(whenOf(first));
    expect(names[1]).toContain(whenOf(later));
  });

  describe("focus after Dismiss (#137)", () => {
    it("moves to the next warning's Dismiss button", () => {
      show([first, second, third]);
      showAllRows();
      fireEvent.click(dismissButton(second));
      expect(dismissButton(third)).toHaveFocus();
    });

    it("moves to the previous warning's Dismiss button when the last row goes", () => {
      show([first, second]);
      showAllRows();
      fireEvent.click(dismissButton(second));
      expect(dismissButton(first)).toHaveFocus();
    });

    it("moves to the schedule heading when no warning is left", () => {
      show([first]);
      fireEvent.click(dismissButton(first));
      expect(screen.getByRole("heading", { name: "Schedule" })).toHaveFocus();
    });

    it("ignores a held Enter after the first press, but not a held Tab", () => {
      show([first]);
      const button = dismissButton(first);
      // fireEvent returns false when the event's default was prevented.
      expect(fireEvent.keyDown(button, { key: "Enter" })).toBe(true);
      expect(fireEvent.keyDown(button, { key: "Tab", repeat: true })).toBe(true);
      expect(fireEvent.keyDown(button, { key: "Enter", repeat: true })).toBe(false);
    });
  });

  it("keeps a pair dismissed when the notice is mounted again, as on a move between Home and Calendar", () => {
    const notice = (mounted: boolean) => (mounted ? <Screen overlaps={[first]} onOpenEvent={vi.fn()} /> : null);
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

describe("OverlapNotice with several overlaps (#136)", () => {
  const toggle = () => screen.getByRole("button", { name: /^Show (all|fewer)/ });
  const rows = () => screen.getAllByRole("listitem");
  const dismiss = (overlap: Overlap) => fireEvent.click(dismissButton(overlap));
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
    dismiss(first);
    expect(heading("2 overlaps")).toBeInTheDocument();
    expect(rows()).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Piano" })).toBeInTheDocument();
  });

  it("moves focus to the warning that replaces the dismissed row while collapsed", () => {
    show([first, second, third]);
    dismissButton(first).focus();
    // The next warning is behind "Show all" at this moment. It takes focus as it comes into view,
    // and focus never passes through the page body on the way.
    const lost = vi.fn();
    const onFocusOut = (e: FocusEvent) => {
      if (!e.relatedTarget) lost();
    };
    document.addEventListener("focusout", onFocusOut);
    fireEvent.click(dismissButton(first));
    document.removeEventListener("focusout", onFocusOut);
    expect(dismissButton(second)).toHaveFocus();
    expect(lost).not.toHaveBeenCalled();
    expect(rows()).toHaveLength(1);
  });

  it("moves focus to the last warning when the toggle goes with the dismissed row", () => {
    show([first, second]);
    fireEvent.click(dismissButton(first));
    expect(dismissButton(second)).toHaveFocus();
  });

  it("moves focus to the row that comes into view, even when it is earlier in the list", () => {
    // 4:30 PM in Chicago: the first clash has ended, so the second is the row shown. Once it goes,
    // the third is next, and after that only the ended one is left.
    vi.setSystemTime(new Date("2026-12-04T22:30:00Z"));
    show([first, second, third]);
    fireEvent.click(dismissButton(second));
    expect(dismissButton(third)).toHaveFocus();
    expect(rows()).toHaveLength(1);
    fireEvent.click(dismissButton(third));
    expect(dismissButton(first)).toHaveFocus();
  });

  it("stays expanded after a Dismiss, and drops the toggle when one is left", () => {
    show([first, second, third]);
    fireEvent.click(toggle());
    dismiss(first);
    expect(rows()).toHaveLength(2);
    expect(toggle()).toHaveAttribute("aria-expanded", "true");
    dismiss(second);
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
