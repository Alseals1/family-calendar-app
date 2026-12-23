import { describe, expect, it } from "vitest";
import { DISPLAY_COPY } from "@/lib/copy";
import { createDisplayLinkSchema, revokeDisplayLinkSchema } from "./schemas";

describe("createDisplayLinkSchema", () => {
  it("trims the label", () => {
    expect(createDisplayLinkSchema.parse({ label: "  Kitchen " })).toEqual({ label: "Kitchen" });
  });

  it("allows 40 characters after trimming", () => {
    expect(createDisplayLinkSchema.safeParse({ label: ` ${"x".repeat(40)} ` }).success).toBe(true);
  });

  it.each([
    ["empty", "", DISPLAY_COPY.labelRequired],
    ["blank", "   ", DISPLAY_COPY.labelRequired],
    ["over 40 characters", "x".repeat(41), DISPLAY_COPY.labelTooLong],
    ["missing", undefined, DISPLAY_COPY.labelRequired],
  ])("rejects a label that is %s", (_name, label, message) => {
    const result = createDisplayLinkSchema.safeParse({ label });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe(message);
  });
});

describe("revokeDisplayLinkSchema", () => {
  it("takes a uuid only", () => {
    expect(revokeDisplayLinkSchema.safeParse({ id: "00000000-0000-4000-8000-0000000000a1" }).success).toBe(true);
    expect(revokeDisplayLinkSchema.safeParse({ id: "kitchen" }).success).toBe(false);
  });
});
