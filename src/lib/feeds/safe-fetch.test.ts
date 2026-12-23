import { describe, expect, it } from "vitest";
import {
  FEED_USER_AGENT,
  safeFetchText,
  testOriginFromEnv,
  type ResolvedAddress,
  type Transport,
  type TransportRequest,
} from "./safe-fetch";

// The fetcher never touches the network here: name resolution and the socket are fakes, so the
// tests can prove which address a request was pinned to (spec criterion 12).

const PUBLIC = "93.184.215.14";
const CALENDAR = "BEGIN:VCALENDAR\r\nEND:VCALENDAR\r\n";

function bytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

async function* chunks(...parts: Uint8Array[]) {
  for (const part of parts) yield part;
}

function resolver(table: Record<string, string[]>) {
  const asked: string[] = [];
  const resolve = async (hostname: string): Promise<ResolvedAddress[]> => {
    asked.push(hostname);
    const list = table[hostname];
    if (!list) throw Object.assign(new Error("getaddrinfo ENOTFOUND"), { code: "ENOTFOUND" });
    return list.map((address) => ({ address, family: address.includes(":") ? 6 : 4 }));
  };
  return { resolve, asked };
}

type Reply = { status?: number; headers?: Record<string, string>; body?: string | Uint8Array[] };

function transport(replies: Record<string, Reply>) {
  const requests: TransportRequest[] = [];
  const send: Transport = async (request) => {
    requests.push(request);
    const reply = replies[request.url.href];
    if (!reply) throw Object.assign(new Error("connect ECONNREFUSED"), { code: "ECONNREFUSED" });
    const body = typeof reply.body === "string" || reply.body === undefined ? [bytes(reply.body ?? "")] : reply.body;
    return { status: reply.status ?? 200, headers: reply.headers ?? {}, body: chunks(...body) };
  };
  return { send, requests };
}

describe("safeFetchText", () => {
  it("fetches a public calendar and connects only to the checked address", async () => {
    const { resolve } = resolver({ "school.example.test": [PUBLIC] });
    const { send, requests } = transport({ "https://school.example.test/cal.ics": { body: CALENDAR } });
    const result = await safeFetchText("https://school.example.test/cal.ics", { resolve, transport: send });
    expect(result).toEqual({ ok: true, text: CALENDAR });
    expect(requests).toHaveLength(1);
    expect(requests[0].address).toBe(PUBLIC);
    expect(requests[0].url.hostname).toBe("school.example.test");
  });

  it("sends a plain GET with a generic User-Agent and no cookies", async () => {
    const { resolve } = resolver({ "school.example.test": [PUBLIC] });
    const { send, requests } = transport({ "https://school.example.test/cal.ics": { body: CALENDAR } });
    await safeFetchText("https://school.example.test/cal.ics", { resolve, transport: send });
    const headers = Object.fromEntries(Object.entries(requests[0].headers).map(([k, v]) => [k.toLowerCase(), v]));
    expect(headers["user-agent"]).toBe(FEED_USER_AGENT);
    expect(FEED_USER_AGENT).toBe("FamilyCalendar/1.0 (+calendar subscription)");
    expect(headers.accept).toBe("text/calendar, */*;q=0.1");
    expect(headers.cookie).toBeUndefined();
    expect(headers.authorization).toBeUndefined();
  });

  it("refuses a name that resolves to one public and one private address", async () => {
    const { resolve } = resolver({ "mixed.example.test": [PUBLIC, "10.0.0.5"] });
    const { send, requests } = transport({});
    const result = await safeFetchText("https://mixed.example.test/cal.ics", { resolve, transport: send });
    expect(result).toEqual({ ok: false, error: "blocked_address" });
    expect(requests).toHaveLength(0);
  });

  it.each(["127.0.0.1", "169.254.169.254", "::1", "::ffff:127.0.0.1"])(
    "refuses a host that resolves to %s",
    async (address) => {
      const { resolve } = resolver({ "evil.example.test": [address] });
      const { send, requests } = transport({});
      expect(await safeFetchText("http://evil.example.test/", { resolve, transport: send })).toEqual({
        ok: false,
        error: "blocked_address",
      });
      expect(requests).toHaveLength(0);
    },
  );

  it("refuses a literal private IP without resolving it", async () => {
    const { resolve, asked } = resolver({});
    const { send } = transport({});
    expect(await safeFetchText("http://169.254.169.254/latest/meta-data", { resolve, transport: send })).toEqual({
      ok: false,
      error: "blocked_address",
    });
    expect(await safeFetchText("http://[::1]/", { resolve, transport: send })).toEqual({
      ok: false,
      error: "blocked_address",
    });
    expect(asked).toHaveLength(0);
  });

  it("follows a redirect and checks the new host again", async () => {
    const { resolve } = resolver({ "a.example.test": [PUBLIC], "b.example.test": ["8.8.8.8"] });
    const { send, requests } = transport({
      "https://a.example.test/cal.ics": { status: 302, headers: { location: "https://b.example.test/real.ics" } },
      "https://b.example.test/real.ics": { body: CALENDAR },
    });
    expect(await safeFetchText("https://a.example.test/cal.ics", { resolve, transport: send })).toEqual({
      ok: true,
      text: CALENDAR,
    });
    expect(requests.map((r) => r.address)).toEqual([PUBLIC, "8.8.8.8"]);
  });

  it("refuses a redirect to a private address", async () => {
    const { resolve } = resolver({ "a.example.test": [PUBLIC], "inside.example.test": ["192.168.1.1"] });
    const { send, requests } = transport({
      "https://a.example.test/cal.ics": { status: 301, headers: { location: "http://inside.example.test/" } },
    });
    expect(await safeFetchText("https://a.example.test/cal.ics", { resolve, transport: send })).toEqual({
      ok: false,
      error: "blocked_address",
    });
    expect(requests).toHaveLength(1);
  });

  it("refuses a redirect to another scheme or port", async () => {
    const { resolve } = resolver({ "a.example.test": [PUBLIC] });
    const { send } = transport({
      "https://a.example.test/1": { status: 302, headers: { location: "https://a.example.test:8080/x" } },
      "https://a.example.test/2": { status: 302, headers: { location: "file:///etc/passwd" } },
    });
    expect(await safeFetchText("https://a.example.test/1", { resolve, transport: send })).toEqual({
      ok: false,
      error: "invalid_url",
    });
    expect(await safeFetchText("https://a.example.test/2", { resolve, transport: send })).toEqual({
      ok: false,
      error: "invalid_url",
    });
  });

  it("follows at most 3 redirects", async () => {
    const { resolve } = resolver({ "a.example.test": [PUBLIC] });
    const hop = (n: number): Reply => ({ status: 307, headers: { location: `/hop${n + 1}` } });
    const three = transport({
      "https://a.example.test/hop0": hop(0),
      "https://a.example.test/hop1": hop(1),
      "https://a.example.test/hop2": hop(2),
      "https://a.example.test/hop3": { body: CALENDAR },
    });
    expect((await safeFetchText("https://a.example.test/hop0", { resolve, transport: three.send })).ok).toBe(true);
    const four = transport({
      "https://a.example.test/hop0": hop(0),
      "https://a.example.test/hop1": hop(1),
      "https://a.example.test/hop2": hop(2),
      "https://a.example.test/hop3": hop(3),
      "https://a.example.test/hop4": { body: CALENDAR },
    });
    expect(await safeFetchText("https://a.example.test/hop0", { resolve, transport: four.send })).toEqual({
      ok: false,
      error: "http_error",
    });
    expect(four.requests).toHaveLength(4);
  });

  it("times out", async () => {
    const { resolve } = resolver({ "slow.example.test": [PUBLIC] });
    const send: Transport = (request) =>
      new Promise((_, reject) => {
        request.signal.addEventListener("abort", () => reject(request.signal.reason));
      });
    expect(await safeFetchText("https://slow.example.test/", { resolve, transport: send, timeoutMs: 20 })).toEqual({
      ok: false,
      error: "timeout",
    });
  });

  it("stops reading past the size cap", async () => {
    const { resolve } = resolver({ "big.example.test": [PUBLIC] });
    const big = transport({
      "https://big.example.test/": { body: [bytes("BEGIN:VCALENDAR\r\n"), new Uint8Array(64), new Uint8Array(64)] },
    });
    expect(await safeFetchText("https://big.example.test/", { resolve, transport: big.send, maxBytes: 100 })).toEqual({
      ok: false,
      error: "too_large",
    });
    const declared = transport({
      "https://big.example.test/": { headers: { "content-length": "999999999" }, body: CALENDAR },
    });
    expect(await safeFetchText("https://big.example.test/", { resolve, transport: declared.send })).toEqual({
      ok: false,
      error: "too_large",
    });
  });

  it("accepts only a 2xx status", async () => {
    const { resolve } = resolver({ "a.example.test": [PUBLIC] });
    const { send } = transport({
      "https://a.example.test/404": { status: 404, body: "Not found" },
      "https://a.example.test/500": { status: 500 },
      "https://a.example.test/304": { status: 304 },
    });
    for (const path of ["404", "500", "304"]) {
      expect(await safeFetchText(`https://a.example.test/${path}`, { resolve, transport: send })).toEqual({
        ok: false,
        error: "http_error",
      });
    }
  });

  it("reports an unknown host or a refused connection as unreachable", async () => {
    const { resolve } = resolver({ "a.example.test": [PUBLIC] });
    const { send } = transport({});
    expect(await safeFetchText("https://nowhere.example.test/", { resolve, transport: send })).toEqual({
      ok: false,
      error: "unreachable",
    });
    expect(await safeFetchText("https://a.example.test/", { resolve, transport: send })).toEqual({
      ok: false,
      error: "unreachable",
    });
  });

  it("refuses a URL the validator refuses, before resolving", async () => {
    const { resolve, asked } = resolver({ "a.example.test": [PUBLIC] });
    const { send } = transport({});
    for (const url of ["https://a.example.test:8443/", "ftp://a.example.test/", "https://u:p@a.example.test/"]) {
      expect(await safeFetchText(url, { resolve, transport: send })).toEqual({ ok: false, error: "invalid_url" });
    }
    expect(asked).toHaveLength(0);
  });

  it("never puts the URL in what it returns", async () => {
    const { resolve } = resolver({ "a.example.test": [PUBLIC], "in.example.test": ["10.0.0.1"] });
    const { send } = transport({ "https://a.example.test/secret-token/404": { status: 404 } });
    const results = await Promise.all([
      safeFetchText("https://a.example.test/secret-token/404", { resolve, transport: send }),
      safeFetchText("https://in.example.test/secret-token", { resolve, transport: send }),
      safeFetchText("https://nowhere.example.test/secret-token", { resolve, transport: send }),
      safeFetchText("https://a.example.test:1/secret-token", { resolve, transport: send }),
    ]);
    for (const result of results) expect(JSON.stringify(result)).not.toContain("secret-token");
  });

  describe("the test-only origin", () => {
    const ORIGIN = "http://127.0.0.1:54399";

    it("is read only when the site URL is local", () => {
      expect(
        testOriginFromEnv({ CALENDAR_FEED_TEST_ORIGIN: ORIGIN, NEXT_PUBLIC_SITE_URL: "http://localhost:3000" }),
      ).toBe(ORIGIN);
      expect(
        testOriginFromEnv({ CALENDAR_FEED_TEST_ORIGIN: ORIGIN, NEXT_PUBLIC_SITE_URL: "http://127.0.0.1:3000" }),
      ).toBe(ORIGIN);
      expect(
        testOriginFromEnv({ CALENDAR_FEED_TEST_ORIGIN: ORIGIN, NEXT_PUBLIC_SITE_URL: "https://family.example.test" }),
      ).toBeNull();
      expect(testOriginFromEnv({ CALENDAR_FEED_TEST_ORIGIN: ORIGIN })).toBeNull();
      expect(testOriginFromEnv({ NEXT_PUBLIC_SITE_URL: "http://localhost:3000" })).toBeNull();
      expect(
        testOriginFromEnv({ CALENDAR_FEED_TEST_ORIGIN: "not a url", NEXT_PUBLIC_SITE_URL: "http://localhost:3000" }),
      ).toBeNull();
    });

    it("lets exactly that origin skip the address and port checks", async () => {
      const { resolve } = resolver({ "127.0.0.1": ["127.0.0.1"] });
      const { send, requests } = transport({ [`${ORIGIN}/feed.ics`]: { body: CALENDAR } });
      expect(await safeFetchText(`${ORIGIN}/feed.ics`, { resolve, transport: send, testOrigin: ORIGIN })).toEqual({
        ok: true,
        text: CALENDAR,
      });
      expect(requests[0].address).toBe("127.0.0.1");
    });

    it("does not open any other local origin", async () => {
      const { resolve } = resolver({ "127.0.0.1": ["127.0.0.1"], localhost: ["127.0.0.1"] });
      const { send } = transport({});
      expect(
        await safeFetchText("http://127.0.0.1:54400/feed.ics", { resolve, transport: send, testOrigin: ORIGIN }),
      ).toEqual({ ok: false, error: "invalid_url" });
      expect(await safeFetchText("http://localhost/feed.ics", { resolve, transport: send, testOrigin: ORIGIN })).toEqual({
        ok: false,
        error: "blocked_address",
      });
    });

    it("is closed without the option", async () => {
      const { resolve } = resolver({ "127.0.0.1": ["127.0.0.1"] });
      const { send } = transport({ [`${ORIGIN}/feed.ics`]: { body: CALENDAR } });
      expect(await safeFetchText(`${ORIGIN}/feed.ics`, { resolve, transport: send })).toEqual({
        ok: false,
        error: "invalid_url",
      });
      expect(await safeFetchText("http://127.0.0.1/feed.ics", { resolve, transport: send })).toEqual({
        ok: false,
        error: "blocked_address",
      });
    });
  });
});
