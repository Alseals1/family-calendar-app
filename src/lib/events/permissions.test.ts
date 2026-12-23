import { describe, expect, it } from "vitest";
import { makeEvent, ME, SPOUSE } from "./fixtures";
import { canChangeVisibility, canEditEvent, isImported } from "./permissions";

describe("canEditEvent (EVT-8, D-03)", () => {
  it.each(["private", "shared", "family"] as const)("lets the creator edit a %s event", (visibility) => {
    expect(canEditEvent(makeEvent({ id: "e", created_by: ME, visibility }), ME)).toBe(true);
  });

  it("lets another adult edit a family event", () => {
    expect(canEditEvent(makeEvent({ id: "e", created_by: ME, visibility: "family" }), SPOUSE)).toBe(true);
  });

  it("does not let another adult edit a shared event", () => {
    expect(canEditEvent(makeEvent({ id: "e", created_by: ME, visibility: "shared" }), SPOUSE)).toBe(false);
  });

  it("does not let another adult edit a private event", () => {
    expect(canEditEvent(makeEvent({ id: "e", created_by: ME, visibility: "private" }), SPOUSE)).toBe(false);
  });
});

describe("canChangeVisibility", () => {
  it("is true for a new event", () => {
    expect(canChangeVisibility(null, ME)).toBe(true);
  });

  it("is true for the creator and false for another adult, even on a family event", () => {
    const event = makeEvent({ id: "e", created_by: ME, visibility: "family" });
    expect(canChangeVisibility(event, ME)).toBe(true);
    expect(canChangeVisibility(event, SPOUSE)).toBe(false);
  });
});

describe("imported events (T23, #78)", () => {
  const imported = makeEvent({ id: "e", created_by: ME, visibility: "family", feedId: "feed-1", feedName: "Example School" });

  it("are recognised by their feed", () => {
    expect(isImported(imported)).toBe(true);
    expect(isImported(makeEvent({ id: "e" }))).toBe(false);
  });

  it("are read-only for everyone, the subscriber included", () => {
    expect(canEditEvent(imported, ME)).toBe(false);
    expect(canEditEvent(imported, SPOUSE)).toBe(false);
  });
});
