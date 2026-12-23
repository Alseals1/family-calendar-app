import vm from "node:vm";
import { describe, expect, it, vi } from "vitest";
import { parseFeed } from "./ics";

// A long history must not cost a time zone conversion per date the window drops (issue #133).
// Conversions are counted rather than timed, so a slow machine cannot make this flaky.

const conversions = vi.hoisted(() => ({ count: 0 }));

vi.mock("@date-fns/tz", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@date-fns/tz")>();
  class CountingTZDate extends actual.TZDate {
    // `any`: TZDate has several constructor overloads, and they are passed through unchanged.
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    constructor(...args: any[]) {
      // @ts-expect-error -- a rest of unknown length does not match one overload
      super(...args);
      conversions.count += 1;
    }
  }
  return { ...actual, TZDate: CountingTZDate };
});

const NOW = new Date("2030-01-01T12:00:00.000Z");
const SERIES = 400;

// Ended before the window opens: open-ended series would give more rows than one feed may hold.
const series = (i: number) =>
  [
    "BEGIN:VEVENT",
    `UID:history${i}@example.test`,
    "DTSTART;TZID=America/Denver:20150105T100000",
    "DURATION:PT1H",
    "RRULE:FREQ=WEEKLY;UNTIL=20291130T235959Z",
    "SUMMARY:Old club",
    "END:VEVENT",
  ].join("\r\n");

describe("parseFeed: a long history", () => {
  it("reads 400 weekly series from 2015 without converting their past dates", { timeout: 30_000 }, () => {
    const text = ["BEGIN:VCALENDAR", "VERSION:2.0", ...Array.from({ length: SERIES }, (_, i) => series(i)), "END:VCALENDAR", ""].join(
      "\r\n",
    );
    // The parse limit is raised for this test only, so it judges the work done and not the machine.
    const run = vm.Script.prototype.runInNewContext;
    const limit = vi.spyOn(vm.Script.prototype, "runInNewContext").mockImplementation(function (this: vm.Script, context, options) {
      const rest = typeof options === "object" ? options : {};
      return run.call(this, context, { ...rest, timeout: 20_000 });
    });

    try {
      const result = parseFeed(text, { now: NOW, fallbackTimeZone: "America/Denver" });
      if (!result.ok) throw new Error(`parse failed: ${result.error}`);
      expect(new Set(result.events.map((e) => e.uid)).size).toBe(SERIES);
      expect(conversions.count).toBeLessThan(SERIES * 20);
    } finally {
      limit.mockRestore();
    }
  });
});
