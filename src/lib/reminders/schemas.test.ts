import { describe, expect, it } from "vitest";
import { REMINDER_COPY } from "@/lib/copy";
import { pushEndpointSchema, reminderSettingsSchema } from "./schemas";

const valid = { mode: "each", leadMinutes: 30, morningHour: 7, timeZone: "America/Chicago" };

function messages(input: unknown): string[] {
  const parsed = reminderSettingsSchema.safeParse(input);
  return parsed.success ? [] : parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
}

describe("reminderSettingsSchema", () => {
  it("accepts every choice, and the strings a form sends", () => {
    expect(reminderSettingsSchema.parse(valid)).toEqual(valid);
    for (const mode of ["off", "each", "digest"]) expect(messages({ ...valid, mode })).toEqual([]);
    for (const leadMinutes of [10, 30, 60, 1440]) expect(messages({ ...valid, leadMinutes })).toEqual([]);
    for (const morningHour of [6, 7, 8, 9]) expect(messages({ ...valid, morningHour })).toEqual([]);
    expect(reminderSettingsSchema.parse({ ...valid, leadMinutes: "1440", morningHour: "9" })).toEqual({
      ...valid,
      leadMinutes: 1440,
      morningHour: 9,
    });
  });

  it("refuses anything else, with a message from the copy", () => {
    expect(messages({ ...valid, mode: "weekly" })).toEqual([`mode: ${REMINDER_COPY.modeInvalid}`]);
    for (const leadMinutes of [0, 15, "", "abc", null, undefined]) {
      expect(messages({ ...valid, leadMinutes })).toEqual([`leadMinutes: ${REMINDER_COPY.leadInvalid}`]);
    }
    for (const morningHour of [5, 10, "", null]) {
      expect(messages({ ...valid, morningHour })).toEqual([`morningHour: ${REMINDER_COPY.morningInvalid}`]);
    }
    for (const timeZone of ["", "Mars/Base", null, 5]) {
      expect(messages({ ...valid, timeZone })).toEqual([`timeZone: ${REMINDER_COPY.timeZoneInvalid}`]);
    }
  });
});

describe("pushEndpointSchema", () => {
  it("accepts a known push service and refuses the rest", () => {
    expect(pushEndpointSchema(null).safeParse("https://web.push.apple.com/QaBc").success).toBe(true);
    expect(pushEndpointSchema(null).safeParse("https://example.test/push").success).toBe(false);
    expect(pushEndpointSchema(null).safeParse(undefined).success).toBe(false);
  });

  it("accepts the test origin only when it is passed in", () => {
    const local = "http://127.0.0.1:4123/push/1";
    expect(pushEndpointSchema(null).safeParse(local).success).toBe(false);
    expect(pushEndpointSchema("http://127.0.0.1:4123").safeParse(local).success).toBe(true);
  });
});
