import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { REPEAT_COPY, VISIBILITY_LABELS } from "@/lib/copy";
import { localDateTimeToUtc } from "@/lib/dates/zoned";
import { eventColor } from "@/lib/events/color";
import { makeEvent, MEMBERS } from "@/lib/events/fixtures";
import { formatDayTime } from "@/lib/events/format";
import { EventList } from "./event-list";
import { EventRow } from "./event-row";

const CHICAGO = "America/Chicago";

describe("EventRow", () => {
  it("a multi-day timed event keeps the title and lets the time wrap under it", () => {
    const event = makeEvent({
      id: "sleepover",
      title: "Sleepover",
      start_time: localDateTimeToUtc("2026-12-05", "22:00", CHICAGO),
      end_time: localDateTimeToUtc("2026-12-06", "02:00", CHICAGO),
    });
    const time = formatDayTime(event, CHICAGO);
    render(<EventRow event={event} members={MEMBERS} time={time} onOpen={vi.fn()} />);

    const button = screen.getByRole("button");
    const title = screen.getByText("Sleepover", { exact: true });
    const when = screen.getByText(time);
    expect(button).toContainElement(title);
    expect(button).toContainElement(when);
    // The title comes first, then the time.
    expect(title.compareDocumentPosition(when) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    // They share one wrapping line, so the time drops under the title when both do not fit.
    expect(title.parentElement).toBe(when.parentElement);
    expect(title.parentElement).toHaveClass("flex-wrap");
    expect(when).toHaveClass("max-w-full");
    expect(when).not.toHaveClass("shrink-0");
    expect(title).toHaveClass("grow", "min-w-0");
  });

  it("a single-day row still opens the event and keeps its name", () => {
    const event = makeEvent({ id: "band", title: "Band" });
    const onOpen = vi.fn();
    render(<EventRow event={event} members={MEMBERS} time="9:00 AM – 10:00 AM" label="Band, 9:00 AM" onOpen={onOpen} />);

    const button = screen.getByRole("button", { name: "Band, 9:00 AM" });
    expect(button).toHaveTextContent("9:00 AM – 10:00 AM");
    expect(button).toHaveStyle({ borderLeftColor: eventColor(event, MEMBERS) });
    fireEvent.click(button);
    expect(onOpen).toHaveBeenCalledWith("band");
  });
});

// WCAG 2.5.3 (label in name), which axe checks on /calendar and /home: a row's accessible name has to
// contain the text it shows, and the title and time have to be apart in that text.

describe("an event row", () => {
  it("is named by its title and the time it shows", () => {
    render(
      <EventList
        events={[makeEvent({ id: "a", title: "Dentist" })]}
        members={MEMBERS}
        timeZone="UTC"
        onOpenEvent={vi.fn()}
      />,
    );
    const row = screen.getByRole("button");
    expect(row).toHaveAccessibleName("Dentist, 3:00 PM – 4:00 PM");
    expect(row.textContent).toBe("Dentist 3:00 PM – 4:00 PM");
  });
});

// D-28: the viewer's own private events carry the hatch, a lock and the PRD label; nothing else does.
describe("the privacy mark on a row", () => {
  it("draws the hatch and the lock on a private row and ends its name with the label", () => {
    const event = makeEvent({ id: "p", title: "Dentist", visibility: "private" });
    render(<EventRow event={event} members={MEMBERS} time="3:00 PM" onOpen={vi.fn()} />);
    const row = screen.getByRole("button", { name: `Dentist, 3:00 PM, ${VISIBILITY_LABELS.private}` });
    expect(row).toHaveClass("bg-hatch");
    expect(row).toHaveAttribute("data-visibility", "private");
    const lock = row.querySelector("svg.lucide-lock");
    expect(lock).not.toBeNull();
    expect(lock).toHaveAttribute("aria-hidden", "true");
  });

  it.each(["shared", "family"] as const)("draws neither on a %s row, and adds no label", (visibility) => {
    const event = makeEvent({ id: "s", title: "Dentist", visibility });
    render(<EventRow event={event} members={MEMBERS} time="3:00 PM" onOpen={vi.fn()} />);
    const row = screen.getByRole("button", { name: "Dentist, 3:00 PM" });
    expect(row).not.toHaveClass("bg-hatch");
    expect(row).not.toHaveAttribute("data-visibility", "private");
    expect(row.querySelector("svg.lucide-lock")).toBeNull();
  });

  it("marks the row with a 4 px member-color bar, not a dot", () => {
    const event = makeEvent({ id: "b", title: "Band" });
    render(<EventRow event={event} members={MEMBERS} time="3:00 PM" onOpen={vi.fn()} />);
    const row = screen.getByRole("button");
    expect(row).toHaveClass("border-l-4");
    expect(row).toHaveStyle({ borderLeftColor: eventColor(event, MEMBERS) });
  });

  it("sets the time in mono figures", () => {
    render(<EventRow event={makeEvent({ id: "t", title: "Band" })} members={MEMBERS} time="3:00 PM" onOpen={vi.fn()} />);
    expect(screen.getByText("3:00 PM")).toHaveClass("mono-figures");
  });
});

describe("EventRow in the Night Calendar look (D-30)", () => {
  it("fills an ordinary event with its member color, with readable text on top", () => {
    const event = makeEvent({ id: "band", title: "Band" });
    render(<EventRow event={event} members={MEMBERS} time="5:00 PM" onOpen={vi.fn()} />);
    expect(screen.getByRole("button")).toHaveStyle({ backgroundColor: eventColor(event, MEMBERS) });
    expect(screen.getByRole("button").style.color).not.toBe("");
  });

  it("keeps the viewer's own private event on the hatch, with no member fill", () => {
    const event = makeEvent({ id: "dentist", title: "Dentist", visibility: "private" });
    render(<EventRow event={event} members={MEMBERS} time="9:00 AM" onOpen={vi.fn()} />);
    const button = screen.getByRole("button");
    expect(button).toHaveClass("bg-hatch");
    expect(button.style.backgroundColor).toBe("");
  });
});

describe("EventRow for an imported event (T23, #78)", () => {
  it("draws the imported icon after the title and ends the name with the source", () => {
    const event = makeEvent({
      id: "imp",
      title: "Open house",
      visibility: "family",
      calendar_type: "family",
      feedId: "feed-1",
      feedName: "Example School",
    });
    render(<EventRow event={event} members={MEMBERS} time="3:00 PM" onOpen={vi.fn()} />);
    const row = screen.getByRole("button");
    expect(row).toHaveAccessibleName("Open house, 3:00 PM, imported from Example School");
    const icon = row.querySelector("svg.lucide-calendar-arrow-down");
    expect(icon).not.toBeNull();
    expect(icon).toHaveAttribute("aria-hidden", "true");
    expect(icon).toHaveClass("size-4");
  });

  it("draws no imported icon on an ordinary event", () => {
    render(<EventRow event={makeEvent({ id: "o", title: "Band" })} members={MEMBERS} time="3:00 PM" onOpen={vi.fn()} />);
    expect(screen.getByRole("button").querySelector("svg.lucide-calendar-arrow-down")).toBeNull();
  });
});

// T34: the wall display has no details to open, so its rows are plain text, not buttons.
describe("a read-only row", () => {
  const event = makeEvent({ id: "swim", title: "Swim", visibility: "family", calendar_type: "family", assignedMemberIds: ["m-kid1"] });

  it("is not a control and cannot take focus", () => {
    render(<EventRow event={event} members={MEMBERS} time="3:00 PM" />);
    expect(screen.queryByRole("button")).toBeNull();
    const row = screen.getByText("Swim").closest("[data-event-row]");
    expect(row).toHaveTextContent("Swim 3:00 PM");
    expect(row).not.toHaveAttribute("tabindex");
    expect(row).toHaveStyle({ backgroundColor: eventColor(event, MEMBERS) });
  });

  it("says who it is for, so the color is not the only cue", () => {
    render(<EventRow event={event} members={MEMBERS} time="3:00 PM" who="Mia, Leo" />);
    expect(screen.getByText("Mia, Leo")).toBeInTheDocument();
  });

  it.each(["weekly", "monthly"] as const)("says that it repeats %s in words, not by the icon alone", (rule) => {
    const repeating = { ...event, repeat: { rule, until: null, timeZone: CHICAGO } };
    render(<EventRow event={repeating} members={MEMBERS} time="3:00 PM" who="Mia" />);
    expect(screen.getByText(REPEAT_COPY.repeatsLabel[rule])).toHaveClass("sr-only");
    const row = screen.getByText("Swim").closest("[data-event-row]");
    expect(row).toHaveTextContent(new RegExp(`^Swim 3:00 PM ?Mia ${REPEAT_COPY.repeatsLabel[rule]}$`));
  });

  it("turns to the page color with muted ink when muted, never to a lower opacity", () => {
    render(<EventRow event={event} members={MEMBERS} time="3:00 PM" muted />);
    const row = screen.getByText("Swim").closest<HTMLElement>("[data-event-row]");
    expect(row).toHaveClass("bg-background", "text-muted-foreground");
    expect(row?.style.backgroundColor).toBe("");
    expect(row?.className).not.toMatch(/opacity/);
  });

  it("gives a large title its own line, for reading across a room", () => {
    render(<EventRow event={event} members={MEMBERS} time="3:00 PM" who="Mia" large />);
    expect(screen.getByText("Swim")).toHaveClass("basis-full", "text-2xl");
  });
});
