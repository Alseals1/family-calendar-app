import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { localDateTimeToUtc } from "@/lib/dates/zoned";
import { eventColor } from "@/lib/events/color";
import { makeEvent, MEMBERS } from "@/lib/events/fixtures";
import { formatDayTime } from "@/lib/events/format";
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
    const dot = button.querySelector('span[aria-hidden="true"]') as HTMLElement;
    expect(dot).toHaveStyle({ backgroundColor: eventColor(event, MEMBERS) });
    fireEvent.click(button);
    expect(onOpen).toHaveBeenCalledWith("band");
  });
});
