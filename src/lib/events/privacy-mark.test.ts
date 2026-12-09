import { describe, expect, it } from "vitest";
import { makeEvent } from "./fixtures";
import { isOwnPrivateMark } from "./privacy-mark";

describe("isOwnPrivateMark", () => {
  it("marks a private event (only its creator ever receives it)", () => {
    expect(isOwnPrivateMark(makeEvent({ id: "p", visibility: "private" }))).toBe(true);
  });

  it.each(["shared", "family"] as const)("does not mark a %s event", (visibility) => {
    expect(isOwnPrivateMark(makeEvent({ id: visibility, visibility }))).toBe(false);
  });
});
