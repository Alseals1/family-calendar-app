// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const client = { name: "the request's client" };
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(async () => client) }));
vi.mock("@/lib/feeds/mutations", () => ({ refreshStaleFeeds: vi.fn() }));

import { refreshStaleFeeds } from "@/lib/feeds/mutations";
import { POST } from "./route";

const URL_HERE = "http://localhost:3000/api/feeds/refresh-stale";

function request(headers: Record<string, string>, body: string = JSON.stringify({ timeZone: "America/Chicago" })) {
  return new Request(URL_HERE, { method: "POST", headers: { host: "localhost:3000", ...headers }, body });
}

beforeEach(() => {
  vi.mocked(refreshStaleFeeds).mockReset().mockResolvedValue({ refreshed: 1, changed: 2 });
});

describe("POST /api/feeds/refresh-stale (D-31)", () => {
  it("refreshes the caller's stale feeds with the signed-in client and the browser's zone", async () => {
    const response = await POST(request({ origin: "http://localhost:3000" }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ changed: true });
    expect(refreshStaleFeeds).toHaveBeenCalledWith(client, "America/Chicago");
  });

  it("says when nothing changed", async () => {
    vi.mocked(refreshStaleFeeds).mockResolvedValue({ refreshed: 1, changed: 0 });
    const response = await POST(request({ origin: "http://localhost:3000" }));
    expect(await response.json()).toEqual({ changed: false });
  });

  it("compares the origin with the public host behind a proxy", async () => {
    const response = await POST(request({ origin: "https://family.example.test", "x-forwarded-host": "family.example.test" }));
    expect(response.status).toBe(200);
  });

  it.each([
    ["another site", { origin: "https://evil.example.test" }],
    ["another port", { origin: "http://localhost:4000" }],
    ["an opaque origin", { origin: "null" }],
    ["no origin", {}],
  ])("refuses a request from %s", async (_, headers) => {
    const response = await POST(request(headers as Record<string, string>));
    expect(response.status).toBe(403);
    expect(refreshStaleFeeds).not.toHaveBeenCalled();
  });

  it.each([
    ["an unknown zone", JSON.stringify({ timeZone: "Mars/Base" })],
    ["no JSON", "hello"],
    ["an empty body", ""],
  ])("falls back to UTC for %s", async (_, body) => {
    const response = await POST(request({ origin: "http://localhost:3000" }, body));
    expect(response.status).toBe(200);
    expect(refreshStaleFeeds).toHaveBeenCalledWith(client, "UTC");
  });
});
