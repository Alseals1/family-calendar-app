import { render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NEUTRAL_EVENT_COLOR } from "@/lib/colors/palette";
import { toAllDayRange } from "@/lib/dates/all-day";
import { makeEvent, MEMBERS } from "@/lib/events/fixtures";
import type { CalendarEvent } from "@/lib/events/schema";
import { AgendaView } from "./agenda-view";
import { MemberFilter } from "./member-filter";
import { MonthView } from "./month-view";
import { WeekView } from "./week-view";

// CAL-6: an event has the same color in the month, week and agenda, because every view gets the
// full member list, whatever the filter. The color of a member's chip is the same color.

const TZ = "America/Chicago";
const DAY = "2026-12-03";
const KID_COLOR = MEMBERS[2].calendar_color; // m-kid1

function dayEvent(id: string, over: Partial<CalendarEvent>): CalendarEvent {
  const { startTime, endTime } = toAllDayRange(DAY, DAY);
  return makeEvent({ id, title: id, is_all_day: true, start_time: startTime, end_time: endTime, visibility: "family", calendar_type: "family", ...over });
}

const swim = dayEvent("Swim", { assignedMemberIds: ["m-kid1"] });
const bins = dayEvent("Bins", { assignedMemberIds: [] });
const events = [swim, bins];
const noop = vi.fn();

function mockWide() {
  vi.stubGlobal(
    "matchMedia",
    vi.fn().mockImplementation((query: string) => ({ matches: true, media: query, addEventListener: vi.fn(), removeEventListener: vi.fn() })),
  );
}

beforeEach(() => {
  Element.prototype.scrollTo = vi.fn();
  mockWide();
});
afterEach(() => vi.unstubAllGlobals());

const button = (title: string) => screen.getByRole("button", { name: new RegExp(`^${title},`) });
/** The agenda row paints its color on a dot, the month chip and week block on the button itself. */
const dot = (title: string) => within(button(title)).getByText("", { selector: "span[aria-hidden='true']" });

describe("event colors across views (CAL-6)", () => {
  it("month: the assigned child's color, and gray for an unassigned family event", () => {
    render(<MonthView month="2026-12" today={DAY} timeZone={TZ} weekStartsOn={0} members={MEMBERS} events={events} maxLanes={3} selectedDate={null} onSelectDate={noop} onOpenEvent={noop} onShowMore={noop} />);
    expect(button("Swim")).toHaveStyle({ backgroundColor: KID_COLOR });
    expect(button("Bins")).toHaveStyle({ backgroundColor: NEUTRAL_EVENT_COLOR });
  });

  it("week (wide): the same colors", () => {
    render(<WeekView date={DAY} today={DAY} timeZone={TZ} weekStartsOn={0} members={MEMBERS} events={events} selectedDate={null} onSelectDate={noop} onOpenEvent={noop} />);
    expect(button("Swim")).toHaveStyle({ backgroundColor: KID_COLOR });
    expect(button("Bins")).toHaveStyle({ backgroundColor: NEUTRAL_EVENT_COLOR });
  });

  it("agenda: the same colors", () => {
    render(<AgendaView start={DAY} timeZone={TZ} members={MEMBERS} events={events} onOpenEvent={noop} />);
    expect(dot("Swim")).toHaveStyle({ backgroundColor: KID_COLOR });
    expect(dot("Bins")).toHaveStyle({ backgroundColor: NEUTRAL_EVENT_COLOR });
  });

  it("a member's chip color is the color of an event assigned only to that member", () => {
    const assignable = MEMBERS.map((m, i) => ({ ...m, member_name: `M${i}`, member_type: m.user_id ? ("adult" as const) : ("child" as const) }));
    render(<MemberFilter members={assignable} value={["m-kid1"]} onChange={noop} />);
    const chip = screen.getByRole("checkbox", { name: "M2" }).closest("label");
    expect(chip).toHaveStyle({ backgroundColor: KID_COLOR });
  });
});
