import { describe, expect, it } from "vitest";
import { EVENT_COPY } from "@/lib/copy";
import { makeEvent } from "./fixtures";
import {
  eventFormValuesFrom,
  moveStart,
  newEventFormValues,
  repeatRuleDate,
  toEventInput,
  type EventFormValues,
} from "./form-values";

const NOW = new Date("2026-12-03T14:10:00Z");
// A made-up member id (a valid UUID, as the shared schema requires).
const MIA = "3f2a1c9e-8b4d-4e6a-9c1f-2d7e5a0b4c18";

function values(over: Partial<EventFormValues> = {}): EventFormValues {
  return {
    ...newEventFormValues({ now: NOW, timeZone: "UTC", scope: "my" }),
    title: "Dentist",
    ...over,
  };
}

describe("newEventFormValues", () => {
  it("starts at the next :30 in UTC, one hour long, private, with nothing else set", () => {
    expect(newEventFormValues({ now: NOW, timeZone: "UTC", scope: "my" })).toEqual({
      title: "",
      description: "",
      location: "",
      isAllDay: false,
      startDate: "2026-12-03",
      startTime: "14:30",
      endDate: "2026-12-03",
      endTime: "15:30",
      visibility: "private",
      assignedMemberIds: [],
      repeatRule: "none",
      repeatUntil: "",
    });
  });

  it("rounds in the browser's zone", () => {
    const v = newEventFormValues({ now: NOW, timeZone: "America/New_York", scope: "my" });
    expect([v.startDate, v.startTime, v.endTime]).toEqual(["2026-12-03", "09:30", "10:30"]);
  });

  it("defaults to Family visibility from the family scope", () => {
    expect(newEventFormValues({ now: NOW, timeZone: "UTC", scope: "family" }).visibility).toBe("family");
  });

  it("moves the start to a preset date and the end by the same number of days", () => {
    const late = new Date("2026-12-03T23:10:00Z");
    const v = newEventFormValues({ now: late, timeZone: "UTC", scope: "my", date: "2026-12-10" });
    expect([v.startDate, v.startTime, v.endDate, v.endTime]).toEqual([
      "2026-12-10",
      "23:30",
      "2026-12-11",
      "00:30",
    ]);
  });
});

describe("eventFormValuesFrom", () => {
  it("prefills a timed event in the viewer's zone", () => {
    const event = makeEvent({
      id: "e1",
      title: "Dentist",
      description: "Bring the card",
      location: "Main St",
      start_time: "2026-12-03T14:00:00.000Z",
      end_time: "2026-12-03T15:30:00.000Z",
      visibility: "family",
      assignedMemberIds: [MIA],
    });
    expect(eventFormValuesFrom(event, "America/New_York", NOW)).toEqual({
      title: "Dentist",
      description: "Bring the card",
      location: "Main St",
      isAllDay: false,
      startDate: "2026-12-03",
      startTime: "09:00",
      endDate: "2026-12-03",
      endTime: "10:30",
      visibility: "family",
      assignedMemberIds: [MIA],
      repeatRule: "none",
      repeatUntil: "",
    });
  });

  it("shows empty text for a missing description and location", () => {
    const v = eventFormValuesFrom(makeEvent({ id: "e1" }), "UTC", NOW);
    expect([v.description, v.location]).toEqual(["", ""]);
  });

  it.each(["America/Los_Angeles", "Pacific/Auckland"])(
    "keeps the same dates for an all-day event in %s",
    (zone) => {
      const event = makeEvent({
        id: "e2",
        is_all_day: true,
        start_time: "2026-12-03T00:00:00.000Z",
        end_time: "2026-12-05T00:00:00.000Z",
      });
      const v = eventFormValuesFrom(event, zone, NOW);
      expect([v.isAllDay, v.startDate, v.endDate]).toEqual([true, "2026-12-03", "2026-12-04"]);
    },
  );
});

describe("toEventInput", () => {
  it("converts local date and time to UTC ISO strings in the given zone", () => {
    const result = toEventInput(
      values({ startTime: "09:00", endTime: "10:00" }),
      "America/Los_Angeles",
    );
    expect(result).toEqual({
      ok: true,
      input: {
        title: "Dentist",
        description: "",
        location: "",
        isAllDay: false,
        startTime: "2026-12-03T17:00:00.000Z",
        endTime: "2026-12-03T18:00:00.000Z",
        visibility: "private",
        assignedMemberIds: [],
        repeatRule: "none",
        repeatUntil: null,
        timeZone: "America/Los_Angeles",
      },
    });
  });

  it("sends an all-day event as midnight UTC with an exclusive end", () => {
    const result = toEventInput(
      values({ isAllDay: true, startDate: "2026-12-03", endDate: "2026-12-04" }),
      "Pacific/Auckland",
    );
    expect(result.ok && result.input).toMatchObject({
      isAllDay: true,
      startTime: "2026-12-03T00:00:00.000Z",
      endTime: "2026-12-05T00:00:00.000Z",
    });
  });

  it("ignores the time strings of an all-day event", () => {
    const result = toEventInput(
      values({ isAllDay: true, startTime: "garbage", endTime: "" }),
      "UTC",
    );
    expect(result.ok).toBe(true);
  });

  it.each(["America/Los_Angeles", "Pacific/Auckland"])(
    "round-trips an event through the form and back in %s",
    (zone) => {
      const timed = makeEvent({
        id: "t",
        start_time: "2026-12-03T14:00:00.000Z",
        end_time: "2026-12-03T15:30:00.000Z",
      });
      const allDay = makeEvent({
        id: "a",
        is_all_day: true,
        start_time: "2026-12-03T00:00:00.000Z",
        end_time: "2026-12-05T00:00:00.000Z",
      });
      for (const event of [timed, allDay]) {
        const result = toEventInput(eventFormValuesFrom(event, zone, NOW), zone);
        expect(result.ok && result.input).toMatchObject({
          startTime: event.start_time,
          endTime: event.end_time,
        });
      }
    },
  );

  it("passes the chosen members and visibility through", () => {
    const result = toEventInput(values({ visibility: "family", assignedMemberIds: [MIA] }), "UTC");
    expect(result.ok && result.input).toMatchObject({ visibility: "family", assignedMemberIds: [MIA] });
  });

  it("rejects an end before the start, and an end equal to the start", () => {
    for (const endTime of ["14:00", "14:30"]) {
      const result = toEventInput(values({ endTime }), "UTC");
      expect(result).toEqual({ ok: false, fieldErrors: { endTime: EVENT_COPY.endBeforeStart } });
    }
  });

  it("rejects an all-day end date before the start date", () => {
    const result = toEventInput(
      values({ isAllDay: true, startDate: "2026-12-05", endDate: "2026-12-03" }),
      "UTC",
    );
    expect(result).toEqual({ ok: false, fieldErrors: { endTime: EVENT_COPY.endBeforeStart } });
  });

  it("requires a title", () => {
    const result = toEventInput(values({ title: "   " }), "UTC");
    expect(result).toEqual({ ok: false, fieldErrors: { title: EVENT_COPY.titleRequired } });
  });

  it("reports an invalid date on the start", () => {
    const result = toEventInput(values({ startDate: "2026-13-45" }), "UTC");
    expect(result).toEqual({ ok: false, fieldErrors: { startTime: EVENT_COPY.timeInvalid } });
  });

  it("reports an empty end time on the end", () => {
    const result = toEventInput(values({ endTime: "" }), "UTC");
    expect(result).toEqual({ ok: false, fieldErrors: { endTime: EVENT_COPY.timeInvalid } });
  });
});

describe("moveStart", () => {
  it("moves the end by the same number of days when the start date changes", () => {
    // Defaults: 2026-12-03 14:30 to 15:30.
    const next = moveStart(values(), { startDate: "2026-12-10" });
    expect(next.startDate).toBe("2026-12-10");
    expect(next.startTime).toBe("14:30");
    expect(next.endDate).toBe("2026-12-10");
    expect(next.endTime).toBe("15:30");
  });

  it("keeps the length when the start time changes", () => {
    const next = moveStart(values(), { startTime: "16:00" });
    expect(next.startTime).toBe("16:00");
    expect(next.endDate).toBe("2026-12-03");
    expect(next.endTime).toBe("17:00");
  });

  it("carries the end over midnight when the start time pushes it past", () => {
    const next = moveStart(values(), { startTime: "23:30" });
    expect(next.endDate).toBe("2026-12-04");
    expect(next.endTime).toBe("00:30");
  });

  it("keeps a duration that crosses days", () => {
    const base = values({ startDate: "2026-12-03", startTime: "22:00", endDate: "2026-12-04", endTime: "02:00" });
    const next = moveStart(base, { startDate: "2026-12-20" });
    expect(next.endDate).toBe("2026-12-21");
    expect(next.endTime).toBe("02:00");
  });

  it("moves an earlier start back and the end with it", () => {
    const next = moveStart(values(), { startTime: "09:00" });
    expect(next.endTime).toBe("10:00");
    expect(next.endDate).toBe("2026-12-03");
  });

  it("moves only the end date of an all-day event, by the same days", () => {
    const base = values({ isAllDay: true, startDate: "2026-12-03", endDate: "2026-12-05" });
    const next = moveStart(base, { startDate: "2026-12-10" });
    expect(next.startDate).toBe("2026-12-10");
    expect(next.endDate).toBe("2026-12-12");
    expect(next.startTime).toBe(base.startTime);
    expect(next.endTime).toBe(base.endTime);
  });

  it("leaves the end alone when the old or new start is not a readable date or time", () => {
    expect(moveStart(values(), { startDate: "" }).endDate).toBe("2026-12-03");
    expect(moveStart(values(), { startTime: "" }).endTime).toBe("15:30");
    const blank = values({ startDate: "" });
    expect(moveStart(blank, { startDate: "2026-12-10" }).endDate).toBe("2026-12-03");
  });

  it("changes nothing else", () => {
    const base = values({ title: "Keep", location: "Home" });
    expect(moveStart(base, { startDate: "2026-12-10" })).toMatchObject({ title: "Keep", location: "Home" });
  });
});

describe("repeat values (T21)", () => {
  it("prefills the series' rule and end date", () => {
    const event = makeEvent({
      id: "s",
      seriesId: "s",
      occurrenceDate: "2026-12-03",
      repeat: { rule: "monthly", until: "2027-06-03", timeZone: "UTC" },
    });
    expect(eventFormValuesFrom(event, "UTC", NOW)).toMatchObject({ repeatRule: "monthly", repeatUntil: "2027-06-03" });
  });

  it("sends the rule, the end date and the viewer's zone", () => {
    const result = toEventInput(values({ repeatRule: "weekly", repeatUntil: "2027-01-07" }), "America/Chicago");
    expect(result).toMatchObject({ ok: true, input: { repeatRule: "weekly", repeatUntil: "2027-01-07", timeZone: "America/Chicago" } });
  });

  it("sends no end date when the field is empty", () => {
    const result = toEventInput(values({ repeatRule: "weekly", repeatUntil: "" }), "UTC");
    expect(result).toMatchObject({ ok: true, input: { repeatUntil: null } });
  });

  it("reports an end date before the start on the end-date field", () => {
    const result = toEventInput(values({ repeatRule: "weekly", repeatUntil: "2026-12-02" }), "UTC");
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.fieldErrors.repeatUntil).toBeDefined();
  });
});

describe("repeatRuleDate (review F2)", () => {
  const on = (startDate: string) => values({ startDate });

  it("is the start date for a new or single event", () => {
    expect(repeatRuleDate(on("2026-12-09"), on("2026-12-09"))).toBe("2026-12-09");
  });

  it("is the occurrence's date under the rule while the start date is unchanged, even on a moved one-off", () => {
    expect(repeatRuleDate(on("2026-12-09"), on("2026-12-09"), "2026-12-08")).toBe("2026-12-08");
  });

  it("is the new start date once the person changes it", () => {
    expect(repeatRuleDate(on("2026-12-10"), on("2026-12-09"), "2026-12-08")).toBe("2026-12-10");
  });
});
