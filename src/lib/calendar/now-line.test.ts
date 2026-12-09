import { describe, expect, it } from "vitest";
import { toAllDayRange } from "@/lib/dates/all-day";
import { localDateTimeToUtc } from "@/lib/dates/zoned";
import { makeEvent } from "@/lib/events/fixtures";
import type { CalendarEvent } from "@/lib/events/schema";
import { nowTime, splitAtNow } from "./now-line";

const CHICAGO = "America/Chicago";

const timed = (id: string, start: string, end: string, date = "2026-12-09"): CalendarEvent =>
  makeEvent({ id, start_time: localDateTimeToUtc(date, start, CHICAGO), end_time: localDateTimeToUtc(date, end, CHICAGO) });
const at = (time: string, date = "2026-12-09") => new Date(localDateTimeToUtc(date, time, CHICAGO));
const ids = (events: CalendarEvent[]) => events.map((e) => e.id);

describe("splitAtNow", () => {
  const morning = timed("morning", "09:00", "10:00");
  const lunch = timed("lunch", "12:00", "13:00");
  const evening = timed("evening", "18:00", "19:00");

  it("puts events that have started before the line and the rest after it", () => {
    const { started, upcoming } = splitAtNow([morning, lunch, evening], at("11:00"));
    expect(ids(started)).toEqual(["morning"]);
    expect(ids(upcoming)).toEqual(["lunch", "evening"]);
  });

  it("treats an event that starts exactly now as started", () => {
    const { started, upcoming } = splitAtNow([morning, lunch], at("12:00"));
    expect(ids(started)).toEqual(["morning", "lunch"]);
    expect(upcoming).toEqual([]);
  });

  it("keeps an event that starts a minute from now upcoming", () => {
    expect(ids(splitAtNow([lunch], at("11:59")).upcoming)).toEqual(["lunch"]);
  });

  it("always puts an all-day event before the line, and an event that began on an earlier day", () => {
    const { startTime, endTime } = toAllDayRange("2026-12-09", "2026-12-09");
    const allDay = makeEvent({ id: "all-day", is_all_day: true, start_time: startTime, end_time: endTime });
    const overnight = makeEvent({
      id: "overnight",
      start_time: localDateTimeToUtc("2026-12-08", "22:00", CHICAGO),
      end_time: localDateTimeToUtc("2026-12-09", "07:00", CHICAGO),
    });
    const { started, upcoming } = splitAtNow([allDay, overnight, evening], at("00:05"));
    expect(ids(started)).toEqual(["all-day", "overnight"]);
    expect(ids(upcoming)).toEqual(["evening"]);
  });

  it("handles an empty list", () => {
    expect(splitAtNow([], at("12:00"))).toEqual({ started: [], upcoming: [] });
  });

  it("splits in the viewer's zone: 23:30 in Chicago is already tomorrow in UTC", () => {
    const late = timed("late", "23:45", "23:59");
    const early = timed("early", "22:00", "23:00");
    const now = at("23:30");
    expect(now.toISOString().slice(0, 10)).toBe("2026-12-10");
    const { started, upcoming } = splitAtNow([early, late], now);
    expect(ids(started)).toEqual(["early"]);
    expect(ids(upcoming)).toEqual(["late"]);
  });
});

describe("nowTime", () => {
  it("formats the time in the viewer's zone", () => {
    expect(nowTime(at("12:05"), CHICAGO)).toBe("12:05 PM");
    expect(nowTime(at("23:30"), CHICAGO)).toBe("11:30 PM");
  });
});
