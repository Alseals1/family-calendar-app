import { describe, expect, it } from "vitest";
import { isNavItemActive, NAV_ITEMS } from "./nav-items";

describe("NAV_ITEMS", () => {
  it("lists home, calendar, family and settings in order", () => {
    expect(NAV_ITEMS.map(({ id, href }) => [id, href])).toEqual([
      ["home", "/home"],
      ["calendar", "/calendar"],
      ["family", "/family"],
      ["settings", "/settings"],
    ]);
  });
});

describe("isNavItemActive", () => {
  it("matches the exact path", () => {
    expect(isNavItemActive("/calendar", "/calendar")).toBe(true);
  });

  it("matches a path below the item", () => {
    expect(isNavItemActive("/calendar/2026-12", "/calendar")).toBe(true);
  });

  it("does not match a path that only shares a prefix", () => {
    expect(isNavItemActive("/calendarx", "/calendar")).toBe(false);
  });

  it("matches no item on the root path", () => {
    for (const { href } of NAV_ITEMS) expect(isNavItemActive("/", href)).toBe(false);
  });
});
