import { describe, expect, it } from "vitest";
import { initials } from "./initials";

describe("initials", () => {
  it.each([
    ["Mia", "M"],
    ["mia rose", "MR"],
    ["  Leo   Max  Smith ", "LM"],
    ["Åsa Öberg", "ÅÖ"],
    ["李 小龙", "李小"],
    ["", "?"],
    ["   ", "?"],
  ])("%j gives %j", (name, expected) => {
    expect(initials(name)).toBe(expected);
  });
});
