import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DISPLAY_COPY, EVENT_COPY, HOME_COPY } from "@/lib/copy";
import type { DisplayData } from "@/lib/display/snapshot";
import { makeEvent } from "@/lib/events/fixtures";
import { DisplayScreen } from "./display-screen";

vi.mock("@/components/events/use-browser-time-zone", () => ({ useBrowserTimeZone: () => "America/Chicago" }));

const TOKEN = "A".repeat(43);
const SECOND = 1000;
const MINUTE = 60 * SECOND;
const NOW = new Date("2026-12-21T20:00:00Z"); // Monday 2:00 PM in Chicago

const family = (id: string, title: string, start: string, end: string, assignedMemberIds: string[] = []) =>
  makeEvent({
    id,
    title,
    start_time: start,
    end_time: end,
    visibility: "family",
    calendar_type: "family",
    assignedMemberIds,
  });

const DATA: DisplayData = {
  members: [
    { id: "alex", name: "Alex", color: "#2563eb", kind: "adult" },
    { id: "mia", name: "Mia", color: "#16a34a", kind: "child" },
  ],
  events: [
    family("run", "School run", "2026-12-21T14:00:00Z", "2026-12-21T14:30:00Z", ["alex"]),
    family("pizza", "Pizza night", "2026-12-22T00:00:00Z", "2026-12-22T01:00:00Z", ["mia"]),
    family("bins", "Bins out", "2026-12-22T02:00:00Z", "2026-12-22T02:30:00Z"),
    family("swim", "Swim lesson", "2026-12-23T22:00:00Z", "2026-12-23T23:00:00Z", ["mia"]),
  ],
};

const fetchMock = vi.fn();
const reply = (status: number, body: unknown) => async () => new Response(JSON.stringify(body), { status });
const ok = (data = DATA) => reply(200, { status: "ok", data });

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

async function show() {
  const view = render(<DisplayScreen token={TOKEN} />);
  await advance(0);
  return view;
}

const row = (title: string) => screen.getByText(title).closest<HTMLElement>("[data-event-row]");
const today = () => screen.getByRole("region", { name: HOME_COPY.todayHeading });
const upcoming = () => screen.getByRole("region", { name: HOME_COPY.upcomingHeading });
const mia = () => screen.getByRole("button", { name: HOME_COPY.pulseColumn("Mia", 1) });

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  fetchMock.mockReset();
  fetchMock.mockImplementation(ok());
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("DisplayScreen", () => {
  it("loads, then shows today and the next 7 days", async () => {
    render(<DisplayScreen token={TOKEN} />);
    expect(screen.getByText(DISPLAY_COPY.loading)).toBeInTheDocument();
    await advance(0);
    expect(screen.queryByText(DISPLAY_COPY.loading)).toBeNull();

    const url = new URL(fetchMock.mock.calls[0][0], "http://localhost");
    expect(url.pathname).toBe(`/display/${TOKEN}/snapshot`);
    expect(url.searchParams.get("from")).toBe("2026-12-21T06:00:00.000Z");
    expect(url.searchParams.get("to")).toBe("2026-12-29T06:00:00.000Z");

    expect(screen.getByText("Monday")).toBeInTheDocument();
    expect(within(today()).getByText("Pizza night")).toBeInTheDocument();
    expect(within(today()).queryByText("Swim lesson")).toBeNull();
    expect(within(upcoming()).getByText("Swim lesson")).toBeInTheDocument();
    expect(within(upcoming()).getByText("Mia")).toBeInTheDocument();
  });

  it("makes the rows of the next 7 days dense on a landscape screen, not today's", async () => {
    await show();
    expect(row("Swim lesson")).toHaveClass("lg:landscape:py-0.5");
    expect(row("Swim lesson")!.innerHTML).toContain("lg:landscape:max-w-[11ch]");
    for (const title of ["School run", "Pizza night"]) {
      expect(row(title)!.outerHTML).not.toContain("lg:landscape:");
    }
  });

  it("puts the now line between what is over and what is next, and moves it each minute", async () => {
    await show();
    const line = screen.getByRole("separator", { name: HOME_COPY.nowLine("2:00 PM") });
    expect(row("School run")!.compareDocumentPosition(line) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(line.compareDocumentPosition(row("Pizza night")!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    await advance(MINUTE);
    expect(screen.getByRole("separator", { name: HOME_COPY.nowLine("2:01 PM") })).toBeInTheDocument();
  });

  it("keeps today's all-day events above the part that scrolls, and says how many more there are", async () => {
    const allDay = (id: string, title: string) => ({
      ...family(id, title, "2026-12-21T00:00:00Z", "2026-12-22T00:00:00Z"),
      is_all_day: true,
    });
    const events = [allDay("a", "Grandma visits"), allDay("b", "Library books due"), ...DATA.events];
    fetchMock.mockImplementation(ok({ ...DATA, events }));
    const { unmount } = await show();
    for (const title of ["Grandma visits", "Library books due"]) {
      expect(row(title)).toHaveTextContent(EVENT_COPY.allDay);
      expect(today()).not.toContainElement(row(title));
      expect(row(title)!.compareDocumentPosition(today()) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    }
    today().scrollTop = 200;
    fireEvent.scroll(today());
    expect(screen.queryByText(/more all day/)).toBeNull();
    unmount();

    // Too many to keep in view: the rest scroll with the day, and words say so once they are hidden.
    const more = [allDay("c", "No school"), allDay("d", "Picture day")];
    fetchMock.mockImplementation(ok({ ...DATA, events: [...events, ...more] }));
    await show();
    for (const title of ["No school", "Picture day"]) expect(today()).toContainElement(row(title));
    expect(screen.queryByText(DISPLAY_COPY.moreAllDay(2))).toBeNull();
    today().scrollTop = 200;
    fireEvent.scroll(today());
    expect(screen.getByText(DISPLAY_COPY.moreAllDay(2))).toBeInTheDocument();
  });

  it("never lets a cancelled all-day event take the place of one that is on", async () => {
    const allDay = (id: string, title: string, isCancelled = false) => ({
      ...family(id, title, "2026-12-21T00:00:00Z", "2026-12-22T00:00:00Z"),
      is_all_day: true,
      isCancelled,
    });
    const events = [
      allDay("a", "Art camp", true),
      allDay("b", "Book fair", true),
      allDay("c", "No school"),
      allDay("d", "Picture day"),
    ];
    fetchMock.mockImplementation(ok({ ...DATA, events: [...events, ...DATA.events] }));
    await show();
    for (const title of ["No school", "Picture day"]) expect(today()).not.toContainElement(row(title));
    for (const title of ["Art camp", "Book fair"]) expect(today()).toContainElement(row(title));
    // Apart from that, the order stays.
    const order = (first: string, second: string) =>
      row(first)!.compareDocumentPosition(row(second)!) & Node.DOCUMENT_POSITION_FOLLOWING;
    expect(order("No school", "Picture day")).toBeTruthy();
    expect(order("Art camp", "Book fair")).toBeTruthy();
  });

  it("says when nothing else is on today", async () => {
    fetchMock.mockImplementation(ok({ ...DATA, events: [DATA.events[0]] }));
    await show();
    expect(screen.getByText(DISPLAY_COPY.nothingElseToday)).toBeInTheDocument();
    expect(within(upcoming()).getByText(HOME_COPY.noEventsUpcoming)).toBeInTheDocument();
  });

  it("keeps the end of the day out of the part that scrolls, in place of More below", async () => {
    fetchMock.mockImplementation(ok({ ...DATA, events: [DATA.events[0]] }));
    await show();
    expect(today()).not.toContainElement(screen.getByText(DISPLAY_COPY.nothingElseToday));

    vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(900);
    vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(400);
    fireEvent.scroll(today());
    expect(screen.queryByText(DISPLAY_COPY.moreBelow)).toBeNull();
  });

  it("has its own words for a day with no events", async () => {
    fetchMock.mockImplementation(ok({ ...DATA, events: [] }));
    await show();
    expect(screen.getByText(HOME_COPY.noEventsToday)).toBeInTheDocument();
    expect(screen.queryByText(DISPLAY_COPY.nothingElseToday)).toBeNull();
  });

  it("counts today's Family events per person", async () => {
    await show();
    const bar = screen.getByRole("group", { name: HOME_COPY.pulseLabel });
    expect(within(bar).getAllByRole("button").map((b) => b.getAttribute("aria-label"))).toEqual([
      HOME_COPY.pulseColumn("Alex", 1),
      HOME_COPY.pulseColumn("Mia", 1),
      HOME_COPY.pulseColumn("Family", 1),
    ]);
    expect(within(bar).queryByText(HOME_COPY.pulseYou)).toBeNull();
  });

  it("highlights a person's events, and clears by Show all or after 30 seconds", async () => {
    await show();
    fireEvent.click(mia());
    expect(mia()).toHaveAttribute("aria-pressed", "true");
    expect(row("Pizza night")).not.toHaveClass("text-muted-foreground");
    expect(row("Swim lesson")).not.toHaveClass("text-muted-foreground");
    expect(row("School run")).toHaveClass("bg-background", "text-muted-foreground");
    expect(row("Bins out")).toHaveClass("text-muted-foreground");

    fireEvent.click(screen.getByRole("button", { name: DISPLAY_COPY.showAll }));
    expect(row("School run")).not.toHaveClass("text-muted-foreground");
    expect(screen.queryByRole("button", { name: DISPLAY_COPY.showAll })).toBeNull();

    fireEvent.click(mia());
    await advance(29 * SECOND);
    expect(mia()).toHaveAttribute("aria-pressed", "true");
    await advance(SECOND);
    expect(mia()).toHaveAttribute("aria-pressed", "false");
  });

  it("is read only: no dialog, no nav, no links, and no control but the Pulse bar", async () => {
    await show();
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(screen.queryByRole("navigation")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
    expect(screen.getAllByRole("button")).toHaveLength(3);
    expect(within(today()).queryByRole("button")).toBeNull();
    expect(within(upcoming()).queryByRole("button")).toBeNull();
  });

  it("says what it shows and when it was updated, and refetches every 5 minutes", async () => {
    await show();
    expect(screen.getByText(DISPLAY_COPY.familyOnly)).toBeInTheDocument();
    expect(screen.getByText(DISPLAY_COPY.updated("2:00 PM"))).toBeInTheDocument();
    await advance(5 * MINUTE);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(screen.getByText(DISPLAY_COPY.updated("2:05 PM"))).toBeInTheDocument();
  });

  it("keeps the last events when a refetch fails, says so in words, and backs off", async () => {
    await show();
    fetchMock.mockRejectedValue(new TypeError("Failed to fetch"));
    await advance(5 * MINUTE);
    const offline = screen.getByText(DISPLAY_COPY.offline("2:00 PM"));
    expect(offline.parentElement?.querySelector("svg.lucide-wifi-off")).not.toBeNull();
    expect(row("Pizza night")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);

    await advance(30 * SECOND);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    await advance(59 * SECOND);
    expect(fetchMock).toHaveBeenCalledTimes(3);
    fetchMock.mockImplementation(ok());
    await advance(SECOND);
    expect(fetchMock).toHaveBeenCalledTimes(4);
    expect(screen.queryByText(/^Offline/)).toBeNull();
  });

  it("explains a first load that fails, and recovers", async () => {
    fetchMock.mockImplementation(reply(500, { status: "error" }));
    await show();
    expect(screen.getByText(DISPLAY_COPY.loadFailed)).toBeInTheDocument();
    fetchMock.mockImplementation(ok());
    await advance(30 * SECOND);
    expect(row("Pizza night")).toBeInTheDocument();
  });

  it("gives up on a request that hangs", async () => {
    await show();
    fetchMock.mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => init.signal?.addEventListener("abort", () => reject(new Error("aborted")))),
    );
    await advance(5 * MINUTE);
    expect(screen.queryByText(/^Offline/)).toBeNull();
    await advance(20 * SECOND);
    expect(screen.getByText(DISPLAY_COPY.offline("2:00 PM"))).toBeInTheDocument();
  });

  it("refetches when the browser comes back online or the page is shown again", async () => {
    await show();
    fireEvent(window, new Event("online"));
    await advance(0);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    fireEvent(document, new Event("visibilitychange"));
    await advance(0);
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  it("switches to the unavailable page when the link is revoked, and stops asking", async () => {
    await show();
    fetchMock.mockImplementation(reply(404, { status: "unavailable" }));
    await advance(5 * MINUTE);
    expect(screen.getByText(DISPLAY_COPY.unavailable)).toBeInTheDocument();
    expect(screen.queryByText("Pizza night")).toBeNull();
    expect(screen.queryByText("Mia")).toBeNull();
    await advance(20 * MINUTE);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("treats a 404 that is not ours as a failed refetch", async () => {
    await show();
    fetchMock.mockImplementation(async () => new Response("<html>Not found</html>", { status: 404 }));
    await advance(5 * MINUTE);
    expect(row("Pizza night")).toBeInTheDocument();
    expect(screen.getByText(DISPLAY_COPY.offline("2:00 PM"))).toBeInTheDocument();
  });

  it("rolls over at local midnight and refetches 2 seconds later", async () => {
    vi.setSystemTime(new Date("2026-12-22T05:58:00Z"));
    await show();
    expect(screen.getByText("Monday")).toBeInTheDocument();
    await advance(2 * MINUTE + 100);
    expect(screen.getByText("Tuesday")).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await advance(2 * SECOND);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const url = new URL(fetchMock.mock.calls[1][0], "http://localhost");
    expect(url.searchParams.get("from")).toBe("2026-12-22T06:00:00.000Z");
  });

  it("makes each column a named region a keyboard can scroll, and marks hidden rows", async () => {
    await show();
    for (const column of [today(), upcoming()]) expect(column).toHaveAttribute("tabindex", "0");
    expect(screen.queryByText(DISPLAY_COPY.moreBelow)).toBeNull();

    vi.spyOn(Element.prototype, "scrollHeight", "get").mockReturnValue(900);
    vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(400);
    fireEvent.scroll(upcoming());
    expect(screen.getAllByText(DISPLAY_COPY.moreBelow)).toHaveLength(1);
    upcoming().scrollTop = 500;
    fireEvent.scroll(upcoming());
    expect(screen.queryByText(DISPLAY_COPY.moreBelow)).toBeNull();
  });

  it("scales the page only while a display is on it", async () => {
    const { unmount } = await show();
    expect(document.documentElement).toHaveAttribute("data-wall-display");
    unmount();
    expect(document.documentElement).not.toHaveAttribute("data-wall-display");
    await advance(10 * MINUTE);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
