import { describe, expect, it } from "vitest";
import { fieldErrors } from "@/lib/auth/schemas";
import { SETTINGS_COPY } from "@/lib/copy";
import { preferencesSchema } from "./schemas";

describe("preferencesSchema", () => {
  it("accepts the form strings and outputs a number for the week start", () => {
    expect(preferencesSchema.parse({ weekStartsOn: "0", defaultView: "month" })).toEqual({
      weekStartsOn: 0,
      defaultView: "month",
    });
    expect(preferencesSchema.parse({ weekStartsOn: "1", defaultView: "agenda" })).toEqual({
      weekStartsOn: 1,
      defaultView: "agenda",
    });
  });

  it("accepts each default view", () => {
    for (const defaultView of ["month", "week", "agenda"]) {
      expect(preferencesSchema.safeParse({ weekStartsOn: "0", defaultView }).success).toBe(true);
    }
  });

  it("also accepts the numbers 0 and 1 (the action's own input)", () => {
    expect(preferencesSchema.parse({ weekStartsOn: 1, defaultView: "week" }).weekStartsOn).toBe(1);
  });

  it.each(["2", "-1", "", "monday", "0.5"])("rejects the week start %j", (weekStartsOn) => {
    const result = preferencesSchema.safeParse({ weekStartsOn, defaultView: "month" });
    expect(result.success).toBe(false);
    expect(fieldErrors(result).weekStartsOn).toBe(SETTINGS_COPY.weekStartsOnInvalid);
  });

  it.each(["day", "", "MONTH"])("rejects the default view %j", (defaultView) => {
    const result = preferencesSchema.safeParse({ weekStartsOn: "0", defaultView });
    expect(result.success).toBe(false);
    expect(fieldErrors(result).defaultView).toBe(SETTINGS_COPY.defaultViewInvalid);
  });

  it("rejects missing fields", () => {
    expect(preferencesSchema.safeParse({}).success).toBe(false);
    expect(preferencesSchema.safeParse({ weekStartsOn: "0" }).success).toBe(false);
    expect(preferencesSchema.safeParse({ defaultView: "month" }).success).toBe(false);
  });
});
