import { describe, expect, it } from "vitest";
import { isAllowedPushEndpoint, pushTestOriginFromEnv } from "./endpoint-policy";

describe("isAllowedPushEndpoint", () => {
  it("accepts the push services of the browsers we support", () => {
    for (const url of [
      "https://web.push.apple.com/QaBc-123",
      "https://fcm.googleapis.com/fcm/send/abc:def",
      "https://updates.push.services.mozilla.com/wpush/v2/abc",
      "https://wns2-by3p.notify.windows.com/w/?token=abc",
    ]) {
      expect(isAllowedPushEndpoint(url, null), url).toBe(true);
    }
  });

  it("refuses look-alikes, credentials, ports, plain http and private addresses", () => {
    for (const url of [
      "https://example.test/push",
      "https://push.apple.com.example.test/x",
      "https://evilpush.apple.com/x",
      "https://user:secret@web.push.apple.com/x",
      "https://web.push.apple.com@example.test/x",
      "https://web.push.apple.com:8443/x",
      "http://web.push.apple.com/x",
      "ftp://web.push.apple.com/x",
      "https://10.0.0.1/x",
      "https://[::1]/x",
      "http://127.0.0.1:4123/x",
      "http://localhost:3000/x",
      "https://web.push.apple.com./x",
      "https://web.push.apple.com/a b",
      "//web.push.apple.com/x",
      "not a url",
      "",
      `https://fcm.googleapis.com/${"a".repeat(1024)}`,
    ]) {
      expect(isAllowedPushEndpoint(url, null), url).toBe(false);
    }
  });

  it("lets through exactly the test origin", () => {
    const origin = "http://127.0.0.1:4123";
    expect(isAllowedPushEndpoint(`${origin}/push/1`, origin)).toBe(true);
    expect(isAllowedPushEndpoint("http://127.0.0.1:4124/push/1", origin)).toBe(false);
    expect(isAllowedPushEndpoint("http://localhost:4123/push/1", origin)).toBe(false);
    expect(isAllowedPushEndpoint("http://user@127.0.0.1:4123/push/1", origin)).toBe(false);
  });
});

describe("pushTestOriginFromEnv", () => {
  const PUSH_TEST_ORIGIN = "http://127.0.0.1:4123";

  it("is read only when the site URL is local", () => {
    expect(pushTestOriginFromEnv({ PUSH_TEST_ORIGIN, NEXT_PUBLIC_SITE_URL: "http://localhost:3000" })).toBe(PUSH_TEST_ORIGIN);
    expect(pushTestOriginFromEnv({ PUSH_TEST_ORIGIN, NEXT_PUBLIC_SITE_URL: "https://family.example.test" })).toBeNull();
    expect(pushTestOriginFromEnv({ PUSH_TEST_ORIGIN })).toBeNull();
    expect(pushTestOriginFromEnv({ NEXT_PUBLIC_SITE_URL: "http://localhost:3000" })).toBeNull();
  });

  it("does not take the calendar feed's variable", () => {
    expect(
      pushTestOriginFromEnv({ CALENDAR_FEED_TEST_ORIGIN: PUSH_TEST_ORIGIN, NEXT_PUBLIC_SITE_URL: "http://localhost:3000" }),
    ).toBeNull();
  });
});
