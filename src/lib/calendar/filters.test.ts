import { describe, expect, it } from "vitest";
import { CALENDAR_SCOPES, filterParams, filtersHref, parseMemberIds, parseScope, withFilters } from "./filters";

const members = [{ id: "a" }, { id: "b" }, { id: "c" }];

describe("parseScope", () => {
  it("reads my and family", () => {
    expect(parseScope("my")).toBe("my");
    expect(parseScope("family")).toBe("family");
  });

  it("falls back to all for a missing, unknown or repeated value", () => {
    expect(parseScope(null)).toBe("all");
    expect(parseScope("")).toBe("all");
    expect(parseScope("everyone")).toBe("all");
    expect(parseScope("MY")).toBe("all");
  });

  it("reads all", () => {
    expect(parseScope("all")).toBe("all");
  });
});

describe("CALENDAR_SCOPES", () => {
  it("lists My, Family, then All visible", () => {
    expect(CALENDAR_SCOPES).toEqual(["my", "family", "all"]);
  });
});

describe("parseMemberIds", () => {
  it("returns nothing for a missing or empty value", () => {
    expect(parseMemberIds(null, members)).toEqual([]);
    expect(parseMemberIds("", members)).toEqual([]);
  });

  it("drops unknown ids and duplicates, and returns the ids in members order", () => {
    expect(parseMemberIds("c,zzz,a,a,", members)).toEqual(["a", "c"]);
  });

  it("keeps a single known id", () => {
    expect(parseMemberIds("b", members)).toEqual(["b"]);
  });
});

describe("filterParams", () => {
  it("leaves the defaults out", () => {
    expect(filterParams({ scope: "all", memberIds: [] }).toString()).toBe("");
  });

  it("writes a scope and members, with the commas readable", () => {
    const params = filterParams({ scope: "family", memberIds: ["a", "b"] });
    expect(params.get("scope")).toBe("family");
    expect(params.get("members")).toBe("a,b");
  });
});

describe("withFilters", () => {
  it("adds the params to a calendar link", () => {
    expect(withFilters("/calendar?view=week&date=2026-12-03", { scope: "family", memberIds: ["a", "b"] })).toBe(
      "/calendar?view=week&date=2026-12-03&scope=family&members=a,b",
    );
  });

  it("overwrites params that are already there", () => {
    expect(withFilters("/calendar?scope=my&view=week&members=c", { scope: "family", memberIds: ["a"] })).toBe(
      "/calendar?scope=family&view=week&members=a",
    );
  });

  it("removes the params when they are the defaults", () => {
    expect(withFilters("/calendar?view=week&scope=family&members=a", { scope: "all", memberIds: [] })).toBe(
      "/calendar?view=week",
    );
    expect(withFilters("/calendar", { scope: "all", memberIds: [] })).toBe("/calendar");
  });
});

describe("filtersHref", () => {
  it("keeps view, month and date and sets the filters", () => {
    const current = new URLSearchParams("view=week&date=2026-12-03&scope=my");
    expect(filtersHref("/calendar", current, { scope: "all", memberIds: ["x"] })).toBe(
      "/calendar?view=week&date=2026-12-03&members=x",
    );
  });

  it("keeps a month and leaves a bare path when nothing is set", () => {
    expect(filtersHref("/calendar", new URLSearchParams("month=2026-11&scope=family"), { scope: "all", memberIds: [] })).toBe(
      "/calendar?month=2026-11",
    );
    expect(filtersHref("/calendar", new URLSearchParams("scope=family"), { scope: "all", memberIds: [] })).toBe("/calendar");
  });

  it("does not change the params it was given", () => {
    const current = new URLSearchParams("scope=my");
    filtersHref("/calendar", current, { scope: "family", memberIds: [] });
    expect(current.toString()).toBe("scope=my");
  });
});
