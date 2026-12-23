import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { localDateTimeToUtc } from "@/lib/dates/zoned";
import { makeEvent, MEMBERS } from "@/lib/events/fixtures";
import { EventList } from "./event-list";

const CHICAGO = "America/Chicago";
const at = (date: string, time: string) => localDateTimeToUtc(date, time, CHICAGO);
const timed = (id: string, start: string, end: string) => makeEvent({ id, start_time: start, end_time: end });

const EVENTS = [
  makeEvent({
    id: "Spring break",
    is_all_day: true,
    start_time: "2026-06-01T00:00:00.000Z",
    end_time: "2026-06-08T00:00:00.000Z",
  }),
  timed("Piano", at("2026-06-03", "10:00"), at("2026-06-03", "11:00")),
  timed("Late show", at("2026-06-03", "20:00"), at("2026-06-04", "00:00")),
  timed("Sleepover", at("2026-06-03", "22:00"), at("2026-06-04", "02:00")),
];

const card = (title: string) => screen.getByText(title).closest("[data-event-row]");
const list = (dense?: boolean) =>
  render(<EventList events={EVENTS} members={MEMBERS} timeZone={CHICAGO} large dense={dense} />);

// #140: a range that names two dates does not fit the short time column, so that row keeps the full card.
describe("a dense list", () => {
  it("makes all-day and single-day timed rows dense", () => {
    list(true);
    for (const title of ["Spring break", "Piano", "Late show"]) expect(card(title)).toHaveClass("lg:landscape:py-0.5");
    expect(screen.getByRole("list")).toHaveClass("lg:landscape:gap-1");
  });

  it("keeps the full card for a timed event that crosses days", () => {
    list(true);
    expect(card("Sleepover")).not.toHaveClass("lg:landscape:py-0.5");
  });

  it("changes nothing when it is not asked for", () => {
    const { container } = list();
    expect(container.innerHTML).not.toContain("lg:landscape:");
  });
});
