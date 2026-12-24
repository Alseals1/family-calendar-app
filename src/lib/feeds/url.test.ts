import { describe, expect, it } from "vitest";
import { FEED_URL_MAX, isSameFeedUrl, normalizeFeedUrl, validateFeedUrl } from "./url";

describe("normalizeFeedUrl", () => {
  it("trims and turns webcal into https", () => {
    expect(normalizeFeedUrl("  webcal://school.example.test/cal.ics ")).toBe("https://school.example.test/cal.ics");
    expect(normalizeFeedUrl("WEBCAL://school.example.test/cal.ics")).toBe("https://school.example.test/cal.ics");
    expect(normalizeFeedUrl("webcals://school.example.test/cal.ics")).toBe("https://school.example.test/cal.ics");
  });

  it("leaves http and https alone", () => {
    expect(normalizeFeedUrl("http://club.example.test/a.ics")).toBe("http://club.example.test/a.ics");
    expect(normalizeFeedUrl("https://club.example.test/a.ics")).toBe("https://club.example.test/a.ics");
  });
});

describe("isSameFeedUrl", () => {
  const stored = "https://school.example.test/Cal/feed.ics?key=AbC";

  it.each([
    [`  ${stored}  `, "surrounding spaces"],
    ["webcal://school.example.test/Cal/feed.ics?key=AbC", "webcal"],
    ["webcals://school.example.test/Cal/feed.ics?key=AbC", "webcals"],
    ["HTTPS://School.Example.TEST/Cal/feed.ics?key=AbC", "scheme and host case"],
    ["https://school.example.test:443/Cal/feed.ics?key=AbC", "a default port"],
    [`${stored}#week`, "a fragment"],
  ])("treats %j as the same link (%s)", (other) => {
    expect(isSameFeedUrl(stored, other)).toBe(true);
    expect(isSameFeedUrl(other, stored)).toBe(true);
  });

  it.each([
    ["https://school.example.test/Cal/other.ics?key=AbC", "another path"],
    ["https://school.example.test/cal/feed.ics?key=AbC", "path case"],
    ["https://school.example.test/Cal/feed.ics?key=abc", "another query"],
    ["http://school.example.test/Cal/feed.ics?key=AbC", "http against https"],
  ])("treats %j as a different link (%s)", (other) => {
    expect(isSameFeedUrl(stored, other)).toBe(false);
  });

  it("compares the normalized text when a value does not parse", () => {
    expect(isSameFeedUrl(" not a link ", "not a link")).toBe(true);
    expect(isSameFeedUrl("not a link", stored)).toBe(false);
  });
});

describe("validateFeedUrl", () => {
  it.each([
    "https://school.example.test/cal.ics",
    "http://school.example.test/cal.ics?token=abc",
    "webcal://school.example.test/cal.ics",
    "https://school.example.test:443/cal.ics",
    "http://school.example.test:80/cal.ics",
  ])("accepts %s", (url) => {
    const result = validateFeedUrl(url);
    expect(result.ok).toBe(true);
  });

  it("returns the normalized URL", () => {
    const result = validateFeedUrl("webcal://school.example.test/cal.ics");
    expect(result.ok && result.url.href).toBe("https://school.example.test/cal.ics");
  });

  it.each([
    ["ftp://school.example.test/cal.ics", "another scheme"],
    ["file:///etc/passwd", "a file URL"],
    ["javascript:alert(1)", "javascript"],
    ["https://school.example.test:8443/cal.ics", "a non-default port"],
    ["http://school.example.test:443/cal.ics", "https's port on http"],
    ["https://user:pass@school.example.test/cal.ics", "userinfo"],
    ["https://user@school.example.test/cal.ics", "a user name"],
    ["not a url", "no URL at all"],
    ["", "an empty string"],
    ["https://", "no host"],
  ])("refuses %s (%s)", (url) => {
    expect(validateFeedUrl(url)).toEqual({ ok: false, error: "invalid_url" });
  });

  it("refuses a URL longer than 2,048 characters", () => {
    const base = "https://school.example.test/";
    expect(validateFeedUrl(base + "a".repeat(FEED_URL_MAX - base.length)).ok).toBe(true);
    expect(validateFeedUrl(base + "a".repeat(FEED_URL_MAX - base.length + 1))).toEqual({
      ok: false,
      error: "invalid_url",
    });
  });
});

describe("validateFeedUrl with the test-only origin", () => {
  it("lets exactly that origin use its port", () => {
    expect(validateFeedUrl("http://127.0.0.1:54399/feed.ics", "http://127.0.0.1:54399").ok).toBe(true);
    expect(validateFeedUrl("http://127.0.0.1:54400/feed.ics", "http://127.0.0.1:54399")).toEqual({
      ok: false,
      error: "invalid_url",
    });
    expect(validateFeedUrl("http://u:p@127.0.0.1:54399/feed.ics", "http://127.0.0.1:54399").ok).toBe(false);
    expect(validateFeedUrl("http://127.0.0.1:54399/feed.ics").ok).toBe(false);
  });
});
