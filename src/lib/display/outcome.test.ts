import { describe, expect, it } from "vitest";
import { DISPLAY_COPY } from "@/lib/copy";
import { displayLinkErrorMessage } from "./outcome";

describe("displayLinkErrorMessage", () => {
  it.each([
    ["display_link_limit", "P0001"],
    ["display_label_invalid", "22023"],
    ["no_family", "P0001"],
    ["display_link_not_found", "P0001"],
  ] as const)("maps %s to its own copy", (message, code) => {
    expect(displayLinkErrorMessage({ code, message })).toBe(DISPLAY_COPY.errors[message]);
  });

  it("never shows the database's own text", () => {
    expect(displayLinkErrorMessage({ code: "XX000", message: "connection to 10.0.0.1 lost" })).toBe(
      DISPLAY_COPY.genericError,
    );
    expect(displayLinkErrorMessage({ code: "42501", message: "display_link_limit" })).toBe(DISPLAY_COPY.genericError);
    expect(displayLinkErrorMessage({})).toBe(DISPLAY_COPY.genericError);
  });
});
