import { describe, expect, it } from "vitest";
import { displayPath, isDisplayToken } from "./token";

const TOKEN = "Ab3_-".repeat(8) + "xyz";

describe("isDisplayToken", () => {
  it("accepts 43 base64url characters", () => {
    expect(TOKEN).toHaveLength(43);
    expect(isDisplayToken(TOKEN)).toBe(true);
  });

  it.each([
    ["an empty string", ""],
    ["42 characters", TOKEN.slice(1)],
    ["44 characters", `${TOKEN}a`],
    ["a plus", `${TOKEN.slice(1)}+`],
    ["a slash", `${TOKEN.slice(1)}/`],
    ["padding", `${TOKEN.slice(1)}=`],
    ["a trailing newline", `${TOKEN}\n`],
  ])("rejects %s", (_label, value) => {
    expect(isDisplayToken(value)).toBe(false);
  });
});

describe("displayPath", () => {
  it("is /display/<token>", () => {
    expect(displayPath(TOKEN)).toBe(`/display/${TOKEN}`);
  });
});
