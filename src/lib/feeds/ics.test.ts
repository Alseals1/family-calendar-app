import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MAX_EVENTS_PER_FEED, parseFeed, type ImportedEventInput } from "./ics";

// Made-up fixtures (a fictional school and club). Spec criteria 9, 10, 13.

const NOW = new Date("2030-01-01T12:00:00.000Z");
const FALLBACK = "America/Denver";

function fixture(name: string): string {
  return readFileSync(join(process.cwd(), "src/lib/feeds/fixtures", name), "utf8");
}

function calendar(...events: string[]): string {
  return ["BEGIN:VCALENDAR", "VERSION:2.0", ...events, "END:VCALENDAR", ""].join("\r\n");
}

function vevent(lines: string[]): string {
  return ["BEGIN:VEVENT", ...lines, "END:VEVENT"].join("\r\n");
}

function parsed(text: string, fallbackTimeZone = FALLBACK) {
  const result = parseFeed(text, { now: NOW, fallbackTimeZone });
  if (!result.ok) throw new Error(`parse failed: ${result.error}`);
  return result;
}

function byUid(events: ImportedEventInput[], uid: string) {
  return events.filter((e) => e.uid === uid);
}

describe("parseFeed: the school fixture", () => {
  const { events, skipped } = parsed(fixture("school.ics"));

  it("converts a TZID time to UTC and keeps the text fields", () => {
    expect(byUid(events, "single-tz@example.test")).toEqual([
      {
        uid: "single-tz@example.test",
        recurrenceId: "",
        title: "Open house",
        description: "Gym, then classrooms",
        location: "Main hall",
        startTime: "2030-01-15T15:00:00.000Z",
        endTime: "2030-01-15T16:30:00.000Z",
        isAllDay: false,
      },
    ]);
  });

  it("stores an all-day value per D-08 and never shifts it across a DST change", () => {
    expect(byUid(events, "allday-dst@example.test")).toEqual([
      expect.objectContaining({
        startTime: "2030-03-09T00:00:00.000Z",
        endTime: "2030-03-11T00:00:00.000Z",
        isAllDay: true,
        recurrenceId: "",
      }),
    ]);
  });

  it("reads a floating time in the feed's X-WR-TIMEZONE", () => {
    expect(byUid(events, "floating@example.test")[0]).toMatchObject({
      startTime: "2030-01-16T15:00:00.000Z",
      endTime: "2030-01-16T16:00:00.000Z",
    });
  });

  it("keeps a UTC time as is", () => {
    expect(byUid(events, "utc@example.test")[0]).toMatchObject({
      startTime: "2030-01-17T12:00:00.000Z",
      endTime: "2030-01-17T13:00:00.000Z",
    });
  });

  it("expands a weekly BYDAY rule with UNTIL, EXDATE and a RECURRENCE-ID override, across DST", () => {
    const practice = byUid(events, "practice@example.test");
    expect(practice).toHaveLength(21);
    const ids = practice.map((e) => e.recurrenceId);
    expect(ids).not.toContain("2030-01-09T21:00:00.000Z");
    expect(new Set(ids).size).toBe(21);
    expect(practice[0]).toMatchObject({
      recurrenceId: "2030-01-07T21:00:00.000Z",
      startTime: "2030-01-07T21:00:00.000Z",
      endTime: "2030-01-07T22:00:00.000Z",
      title: "Practice",
    });
    // The override replaces its generated date, keyed on the original start.
    expect(practice.find((e) => e.recurrenceId === "2030-01-14T21:00:00.000Z")).toMatchObject({
      title: "Practice (moved)",
      startTime: "2030-01-14T23:00:00.000Z",
      endTime: "2030-01-15T00:00:00.000Z",
    });
    // After the US change on 2030-03-10 the local 16:00 is 20:00 UTC.
    expect(practice.find((e) => e.recurrenceId === "2030-03-11T20:00:00.000Z")).toMatchObject({
      startTime: "2030-03-11T20:00:00.000Z",
    });
    // UNTIL includes the last Wednesday.
    expect(practice.at(-1)?.recurrenceId).toBe("2030-03-20T20:00:00.000Z");
  });

  it("expands a daily INTERVAL with COUNT, ending by DURATION", () => {
    expect(byUid(events, "camp@example.test").map((e) => [e.recurrenceId, e.startTime, e.endTime])).toEqual([
      ["2030-02-01T14:00:00.000Z", "2030-02-01T14:00:00.000Z", "2030-02-01T16:00:00.000Z"],
      ["2030-02-03T14:00:00.000Z", "2030-02-03T14:00:00.000Z", "2030-02-03T16:00:00.000Z"],
      ["2030-02-05T14:00:00.000Z", "2030-02-05T14:00:00.000Z", "2030-02-05T16:00:00.000Z"],
    ]);
  });

  it("gives a missing DTEND one day (all-day) or one minute (timed)", () => {
    expect(byUid(events, "noend-allday@example.test")[0]).toMatchObject({
      startTime: "2030-02-01T00:00:00.000Z",
      endTime: "2030-02-02T00:00:00.000Z",
      isAllDay: true,
    });
    expect(byUid(events, "nodtend@example.test")[0]).toMatchObject({
      startTime: "2030-02-02T10:00:00.000Z",
      endTime: "2030-02-02T10:01:00.000Z",
    });
  });

  it("skips no UID, and an end at or before the start, and counts them", () => {
    expect(events.find((e) => e.title === "No UID")).toBeUndefined();
    expect(byUid(events, "backwards@example.test")).toEqual([]);
    expect(byUid(events, "same@example.test")).toEqual([]);
    expect(skipped).toBe(3);
  });

  it("names an empty title (No title)", () => {
    expect(byUid(events, "notitle@example.test")[0].title).toBe("(No title)");
  });

  it("leaves out events outside the window", () => {
    expect(byUid(events, "old@example.test")).toEqual([]);
    expect(byUid(events, "far@example.test")).toEqual([]);
  });

  it("returns rows sorted by start, with no duplicate keys", () => {
    const starts = events.map((e) => e.startTime);
    expect([...starts].sort()).toEqual(starts);
    const keys = events.map((e) => `${e.uid}|${e.recurrenceId}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe("parseFeed: time zones", () => {
  it("uses the feed's VTIMEZONE for a TZID that is not an IANA name", () => {
    const { events } = parsed(fixture("outlook.ics"));
    expect(byUid(events, "winter@example.test")[0].startTime).toBe("2030-01-15T15:00:00.000Z");
    expect(byUid(events, "summer@example.test")[0].startTime).toBe("2030-07-15T14:00:00.000Z");
  });

  it("falls back to the subscriber's zone for an unknown TZID, and counts a warning", () => {
    const { events, skipped } = parsed(fixture("outlook.ics"));
    expect(byUid(events, "unknown-zone@example.test")[0].startTime).toBe("2030-01-16T17:00:00.000Z");
    expect(skipped).toBe(1);
  });

  it("reads a floating time in the subscriber's zone when the feed names none", () => {
    const text = calendar(vevent(["UID:f@example.test", "DTSTART:20300116T090000", "DTEND:20300116T100000", "SUMMARY:F"]));
    expect(parsed(text).events[0].startTime).toBe("2030-01-16T16:00:00.000Z");
    expect(parsed(text, "Europe/Berlin").events[0].startTime).toBe("2030-01-16T08:00:00.000Z");
  });

  it("ignores an X-WR-TIMEZONE that is not a valid zone", () => {
    const text = calendar(
      "X-WR-TIMEZONE:Not/AZone",
      vevent(["UID:f@example.test", "DTSTART:20300116T090000", "DTEND:20300116T100000", "SUMMARY:F"]),
    );
    expect(parsed(text).events[0].startTime).toBe("2030-01-16T16:00:00.000Z");
  });

  it("keeps the last date of an UNTIL given in UTC for a zone east of UTC", () => {
    const text = calendar(
      vevent([
        "UID:berlin@example.test",
        "DTSTART;TZID=Europe/Berlin:20300107T100000",
        "DTEND;TZID=Europe/Berlin:20300107T110000",
        "RRULE:FREQ=WEEKLY;UNTIL=20300114T090000Z",
        "SUMMARY:B",
      ]),
    );
    expect(parsed(text).events.map((e) => e.startTime)).toEqual([
      "2030-01-07T09:00:00.000Z",
      "2030-01-14T09:00:00.000Z",
    ]);
  });

  it("uses the date as the recurrence id of a repeating all-day event", () => {
    const text = calendar(
      vevent(["UID:ad@example.test", "DTSTART;VALUE=DATE:20300107", "RRULE:FREQ=WEEKLY;COUNT=2", "SUMMARY:A"]),
    );
    expect(parsed(text).events.map((e) => [e.recurrenceId, e.startTime, e.endTime])).toEqual([
      ["2030-01-07", "2030-01-07T00:00:00.000Z", "2030-01-08T00:00:00.000Z"],
      ["2030-01-14", "2030-01-14T00:00:00.000Z", "2030-01-15T00:00:00.000Z"],
    ]);
  });
});

describe("parseFeed: the window (−60 to +400 days)", () => {
  const at = (start: string, end: string) =>
    vevent([`UID:${start}@example.test`, `DTSTART:${start}`, `DTEND:${end}`, "SUMMARY:W"]);

  it("keeps what overlaps the window and drops what does not", () => {
    // NOW − 60 days = 2029-11-02T12:00Z; NOW + 400 days = 2031-02-05T12:00Z.
    const text = calendar(
      at("20291102T110000Z", "20291102T120000Z"), // ends exactly at the start: out
      at("20291102T113000Z", "20291102T123000Z"), // overlaps the start: in
      at("20310205T113000Z", "20310205T123000Z"), // overlaps the end: in
      at("20310205T120000Z", "20310205T130000Z"), // starts exactly at the end: out
    );
    expect(parsed(text).events.map((e) => e.uid)).toEqual(["20291102T113000Z@example.test", "20310205T113000Z@example.test"]);
  });

  it("slides with now", () => {
    const text = calendar(at("20290101T100000Z", "20290101T110000Z"));
    expect(parsed(text).events).toEqual([]);
    const result = parseFeed(text, { now: new Date("2029-01-15T00:00:00Z"), fallbackTimeZone: FALLBACK });
    expect(result.ok && result.events).toHaveLength(1);
  });

  it("stops expanding an endless rule at the window's end", () => {
    const text = calendar(
      vevent(["UID:daily@example.test", "DTSTART:20291201T100000Z", "DURATION:PT1H", "RRULE:FREQ=DAILY", "SUMMARY:D"]),
    );
    const { events } = parsed(text);
    expect(events[0].startTime).toBe("2029-12-01T10:00:00.000Z");
    expect(events.at(-1)?.startTime).toBe("2031-02-05T10:00:00.000Z");
  });
});

describe("parseFeed: limits and bad input", () => {
  it("cuts long text and drops empty fields", () => {
    const text = calendar(
      vevent([
        "UID:long@example.test",
        "DTSTART:20300116T090000Z",
        "DTEND:20300116T100000Z",
        `SUMMARY:${"t".repeat(250)}`,
        `DESCRIPTION:${"d".repeat(5100)}`,
        `LOCATION:${"l".repeat(400)}`,
      ]),
      vevent(["UID:empty@example.test", "DTSTART:20300117T090000Z", "DTEND:20300117T100000Z", "SUMMARY:  E  ", "DESCRIPTION:", "LOCATION:"]),
    );
    const [long, empty] = parsed(text).events;
    expect(long.title).toHaveLength(200);
    expect(long.description).toHaveLength(5000);
    expect(long.location).toHaveLength(300);
    expect(empty).toMatchObject({ title: "E", description: null, location: null });
  });

  it("cuts by characters, never inside an emoji, and drops NUL characters", () => {
    const text = calendar(
      vevent(["UID:emoji@example.test", "DTSTART:20300116T090000Z", "DTEND:20300116T100000Z", `SUMMARY:${"😀".repeat(201)}`]),
      vevent(["UID:nul@example.test", "DTSTART:20300117T090000Z", "DTEND:20300117T100000Z", "SUMMARY:A\u0000B"]),
    );
    const [emoji, nul] = parsed(text).events;
    expect(Array.from(emoji.title)).toHaveLength(200);
    expect(emoji.title).toBe("😀".repeat(200));
    expect(nul.title).toBe("AB");
  });

  it("skips a UID longer than 1,000 characters", () => {
    const text = calendar(vevent([`UID:${"u".repeat(1001)}`, "DTSTART:20300116T090000Z", "DTEND:20300116T100000Z", "SUMMARY:U"]));
    expect(parsed(text)).toMatchObject({ events: [], skipped: 1 });
  });

  it("keeps the first of two events with the same UID", () => {
    const one = vevent(["UID:dup@example.test", "DTSTART:20300116T090000Z", "DTEND:20300116T100000Z", "SUMMARY:First"]);
    const two = vevent(["UID:dup@example.test", "DTSTART:20300117T090000Z", "DTEND:20300117T100000Z", "SUMMARY:Second"]);
    const result = parsed(calendar(one, two));
    expect(result.events.map((e) => e.title)).toEqual(["First"]);
    expect(result.skipped).toBe(1);
  });

  it(`refuses more than ${MAX_EVENTS_PER_FEED} events`, () => {
    const many = Array.from({ length: MAX_EVENTS_PER_FEED + 1 }, (_, i) =>
      vevent([`UID:e${i}@example.test`, "DTSTART:20300116T090000Z", "DTEND:20300116T100000Z", "SUMMARY:E"]),
    );
    expect(parseFeed(calendar(...many), { now: NOW, fallbackTimeZone: FALLBACK })).toEqual({
      ok: false,
      error: "too_many_events",
    });
    expect(parsed(calendar(...many.slice(1))).events).toHaveLength(MAX_EVENTS_PER_FEED);
  });

  it.each([
    ["an HTML page", "<!doctype html><html><body>Sign in</body></html>"],
    ["an empty body", ""],
    ["a broken calendar", "BEGIN:VCALENDAR\r\nthis is not ics\r\n"],
    ["a VEVENT on its own", "BEGIN:VEVENT\r\nUID:x\r\nEND:VEVENT\r\n"],
  ])("refuses %s as not_a_calendar, without throwing", (_, text) => {
    expect(parseFeed(text, { now: NOW, fallbackTimeZone: FALLBACK })).toEqual({ ok: false, error: "not_a_calendar" });
  });

  it("accepts a byte-order mark and leading blank lines", () => {
    const text = `\uFEFF\r\n${calendar(vevent(["UID:b@example.test", "DTSTART:20300116T090000Z", "DTEND:20300116T100000Z", "SUMMARY:B"]))}`;
    expect(parsed(text).events).toHaveLength(1);
  });

  it("skips a VEVENT with a broken date instead of failing the feed", () => {
    const text = calendar(
      vevent(["UID:bad@example.test", "DTSTART:notadate", "SUMMARY:Bad"]),
      vevent(["UID:good@example.test", "DTSTART:20300116T090000Z", "DTEND:20300116T100000Z", "SUMMARY:Good"]),
    );
    const result = parsed(text);
    expect(result.events.map((e) => e.uid)).toEqual(["good@example.test"]);
    expect(result.skipped).toBe(1);
  });
});

describe("parseFeed: cancelled events (STATUS:CANCELLED)", () => {
  const weekly = (...extra: string[]) =>
    vevent([
      "UID:practice@example.test",
      "DTSTART:20300107T160000Z",
      "DTEND:20300107T170000Z",
      "RRULE:FREQ=WEEKLY;COUNT=3",
      "SUMMARY:Practice",
      ...extra,
    ]);
  const override = (rid: string, ...extra: string[]) =>
    vevent([
      "UID:practice@example.test",
      `RECURRENCE-ID:${rid}`,
      "DTSTART:20300115T180000Z",
      "DTEND:20300115T190000Z",
      "SUMMARY:Practice (moved)",
      ...extra,
    ]);
  const starts = (text: string) => parsed(text).events.map((e) => e.startTime);

  it("leaves out a cancelled one-off event, and does not count it as unreadable", () => {
    const game = (uid: string, status: string) =>
      vevent([`UID:${uid}@example.test`, "DTSTART:20300116T090000Z", "DTEND:20300116T100000Z", "SUMMARY:Soccer game", `STATUS:${status}`]);
    const result = parsed(calendar(game("off", "CANCELLED"), game("off-lower", "cancelled"), game("on", "CONFIRMED"), game("maybe", "TENTATIVE")));
    expect(result.events.map((e) => e.uid).sort()).toEqual(["maybe@example.test", "on@example.test"]);
    expect(result.skipped).toBe(0);
  });

  it("removes the date a cancelled override names, and keeps the rest of the series", () => {
    const result = parsed(calendar(weekly(), override("20300114T160000Z", "STATUS:CANCELLED")));
    expect(result.events.map((e) => e.startTime)).toEqual(["2030-01-07T16:00:00.000Z", "2030-01-21T16:00:00.000Z"]);
    expect(result.skipped).toBe(0);
  });

  it("leaves out a cancelled override that has no date to replace", () => {
    expect(parsed(calendar(override("20300114T160000Z", "STATUS:CANCELLED")))).toMatchObject({ events: [], skipped: 0 });
  });

  it("leaves out the whole series, moved dates included, when its master is cancelled", () => {
    expect(starts(calendar(weekly("STATUS:CANCELLED"), override("20300114T160000Z")))).toEqual([]);
  });
});

describe("parseFeed: a date-only RECURRENCE-ID on a timed series", () => {
  const series = vevent([
    "UID:club@example.test",
    "DTSTART;TZID=America/Denver:20300107T180000",
    "DTEND;TZID=America/Denver:20300107T190000",
    "RRULE:FREQ=WEEKLY;COUNT=3",
    "SUMMARY:Club",
  ]);
  const moved = (rid: string, summary: string, ...extra: string[]) =>
    vevent([
      "UID:club@example.test",
      rid,
      "DTSTART;TZID=America/Denver:20300115T180000",
      "DTEND;TZID=America/Denver:20300115T190000",
      `SUMMARY:${summary}`,
      ...extra,
    ]);

  it("replaces the occurrence on that local date instead of adding a second one", () => {
    // 18:00 in Denver is the next day in UTC, so this also proves the date is the event's own.
    const result = parsed(calendar(series, moved("RECURRENCE-ID;VALUE=DATE:20300114", "Club (moved)")));
    expect(result.events.map((e) => [e.title, e.recurrenceId, e.startTime])).toEqual([
      ["Club", "2030-01-08T01:00:00.000Z", "2030-01-08T01:00:00.000Z"],
      ["Club (moved)", "2030-01-15T01:00:00.000Z", "2030-01-16T01:00:00.000Z"],
      ["Club", "2030-01-22T01:00:00.000Z", "2030-01-22T01:00:00.000Z"],
    ]);
  });

  it("prefers the override that names the exact time", () => {
    const exact = moved("RECURRENCE-ID;TZID=America/Denver:20300114T180000", "Exact");
    const { events } = parsed(calendar(series, moved("RECURRENCE-ID;VALUE=DATE:20300114", "By date"), exact));
    expect(events.find((e) => e.recurrenceId === "2030-01-15T01:00:00.000Z")?.title).toBe("Exact");
  });

  it("removes the date when that override is cancelled", () => {
    const { events } = parsed(calendar(series, moved("RECURRENCE-ID;VALUE=DATE:20300114", "Club", "STATUS:CANCELLED")));
    expect(events.map((e) => e.startTime)).toEqual(["2030-01-08T01:00:00.000Z", "2030-01-22T01:00:00.000Z"]);
  });
});

describe("parseFeed: the limit on the work one feed can cause", () => {
  const good = vevent(["UID:good@example.test", "DTSTART:20300116T090000Z", "DTEND:20300116T100000Z", "SUMMARY:Good"]);
  const repeating = (uid: string, start: string, rule: string) =>
    vevent([`UID:${uid}@example.test`, `DTSTART:${start}`, "DURATION:PT1M", `RRULE:${rule}`, "SUMMARY:R"]);

  // ical.js loops inside one next() call for these, so only a limit on the whole parse can stop it.
  it.each([
    "FREQ=DAILY;BYMONTH=2;BYMONTHDAY=30",
    "FREQ=DAILY;BYMONTH=2;BYMONTHDAY=30;UNTIL=20310101T000000Z",
    "FREQ=DAILY;BYMONTH=4;BYMONTHDAY=31;COUNT=3",
  ])("stops on a rule that never matches: %s", { timeout: 5_000 }, (rule) => {
    const text = calendar(good, repeating("never", "20300101T100000Z", rule));
    expect(parseFeed(text, { now: NOW, fallbackTimeZone: FALLBACK })).toEqual({ ok: false, error: "timeout" });
  });

  it("stops on many rules with tiny steps from long ago", { timeout: 5_000 }, () => {
    const many = Array.from({ length: 50 }, (_, i) => repeating(`tiny${i}`, "19700101T000000Z", "FREQ=MINUTELY"));
    expect(parseFeed(calendar(...many), { now: NOW, fallbackTimeZone: FALLBACK })).toEqual({ ok: false, error: "timeout" });
  });

  it("still reads a busy calendar with many old weekly series", { timeout: 5_000 }, () => {
    const many = Array.from({ length: 25 }, (_, i) => repeating(`old${i}`, "20150105T100000Z", "FREQ=WEEKLY"));
    const { events } = parsed(calendar(...many));
    expect(new Set(events.map((e) => e.uid)).size).toBe(25);
  });
});

// The window opens 2029-11-02T12:00Z. Dates far before it are dropped early (issue #133), so these
// guard the ones that must not be.
describe("parseFeed: dates before the window", () => {
  const weekly = vevent([
    "UID:old@example.test",
    "DTSTART;TZID=America/Denver:20150105T180000",
    "DURATION:PT1H",
    "RRULE:FREQ=WEEKLY;UNTIL=20291010T000000Z",
    "SUMMARY:Old",
  ]);
  const movedIn = (recurrenceId: string) =>
    vevent([
      "UID:old@example.test",
      recurrenceId,
      "DTSTART;TZID=America/Denver:20300115T180000",
      "DURATION:PT1H",
      "SUMMARY:Moved in",
    ]);

  it.each([
    ["an exact time", "RECURRENCE-ID;TZID=America/Denver:20150112T180000"],
    ["only the date", "RECURRENCE-ID;VALUE=DATE:20150112"],
  ])("imports an old date moved into the window, named by %s", (_, recurrenceId) => {
    const { events, skipped } = parsed(calendar(weekly, movedIn(recurrenceId)));
    expect(events).toEqual([
      expect.objectContaining({
        recurrenceId: "2015-01-13T01:00:00.000Z",
        startTime: "2030-01-16T01:00:00.000Z",
        title: "Moved in",
      }),
    ]);
    expect(skipped).toBe(0);
  });

  it("keeps a long occurrence that starts before the window and overlaps it", () => {
    const long = vevent([
      "UID:long@example.test",
      "DTSTART;TZID=America/Denver:20150105T180000",
      "DURATION:P30D",
      "RRULE:FREQ=WEEKLY;UNTIL=20291010T000000Z",
      "SUMMARY:Long",
    ]);
    expect(parsed(calendar(long)).events.map((e) => e.startTime)).toEqual(["2029-10-09T00:00:00.000Z"]);
  });

  it("keeps a date in a zone far west of UTC that ends just inside the window", () => {
    const west = vevent([
      "UID:west@example.test",
      "DTSTART;TZID=Etc/GMT+12:20291026T010000",
      "DURATION:PT1H",
      "RRULE:FREQ=WEEKLY;COUNT=2",
      "SUMMARY:West",
    ]);
    expect(parsed(calendar(west)).events.map((e) => e.startTime)).toEqual(["2029-11-02T13:00:00.000Z"]);
  });

  it("drops an old RDATE and keeps one inside the window", () => {
    const listed = vevent([
      "UID:rdate@example.test",
      "DTSTART:20150105T100000Z",
      "RDATE:20150106T100000Z,20300115T100000Z",
      "SUMMARY:Listed",
    ]);
    expect(parsed(calendar(listed)).events.map((e) => e.startTime)).toEqual(["2030-01-15T10:00:00.000Z"]);
  });
});
