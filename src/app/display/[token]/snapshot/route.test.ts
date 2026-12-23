// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

// GET /display/<token>/snapshot (T34, #120): the only data the wall display ever loads.

const rpc = vi.fn();
vi.mock("@/lib/supabase/anon", () => ({ createAnonClient: () => ({ rpc }) }));

import { GET } from "./route";

const TOKEN = "Ab3_-".repeat(8) + "xyz";
const FROM = "2026-12-21T06:00:00.000Z";
const TO = "2026-12-29T06:00:00.000Z";

const PAYLOAD = {
  members: [{ id: "m1", name: "Mia", color: "#16a34a", kind: "child", email: "SECRET@example.test" }],
  events: [
    {
      id: "e1",
      title: "Swim",
      start_time: "2026-12-14T23:00:00+00:00",
      end_time: "2026-12-15T00:00:00+00:00",
      is_all_day: false,
      repeat_rule: "weekly",
      repeat_until: null,
      repeat_time_zone: "America/Chicago",
      series_id: null,
      occurrence_date: null,
      is_cancelled: false,
      description: "SECRET note",
      location: "SECRET place",
      created_by: "SECRET creator",
      family_id: "SECRET family",
    },
  ],
  assignments: [{ event_id: "e1", member_id: "m1" }],
};

function get(token = TOKEN, query: Record<string, string> = { from: FROM, to: TO }) {
  const url = `http://localhost:3100/display/${token}/snapshot?${new URLSearchParams(query)}`;
  return GET(new Request(url), { params: Promise.resolve({ token }) });
}

beforeEach(() => {
  rpc.mockReset();
  rpc.mockResolvedValue({ data: PAYLOAD, error: null });
});

describe("GET /display/[token]/snapshot", () => {
  it("returns the expanded Family events and nothing else about them", async () => {
    const response = await get();
    expect(rpc).toHaveBeenCalledWith("display_snapshot", { p_token: TOKEN, p_from: FROM, p_to: TO });
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    const text = await response.text();
    const body = JSON.parse(text);
    expect(body.status).toBe("ok");
    expect(body.data.events.map((e: { occurrenceDate: string }) => e.occurrenceDate)).toEqual(["2026-12-21", "2026-12-28"]);
    expect(text).not.toContain("SECRET");
  });

  it("answers 404 for a malformed token without asking the database", async () => {
    const response = await get("not-a-token");
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ status: "unavailable" });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("answers 404 when the link is revoked or unknown", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    const response = await get();
    expect(response.status).toBe(404);
    expect(await response.json()).toEqual({ status: "unavailable" });
  });

  it.each([
    ["no window", {}],
    ["no end", { from: FROM }],
    ["a date that is not a time", { from: "today", to: TO }],
  ])("answers 400 for %s", async (_name, query) => {
    const response = await get(TOKEN, query as Record<string, string>);
    expect(response.status).toBe(400);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("answers 400 when the database refuses the window", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "22023", message: "display_window_invalid" } });
    expect((await get()).status).toBe(400);
  });

  it("answers 500, with no detail and no log, for any other failure", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    rpc.mockResolvedValue({ data: null, error: { code: "XX000", message: "SECRET host is down" } });
    const failed = await get();
    expect(failed.status).toBe(500);
    expect(await failed.json()).toEqual({ status: "error" });

    rpc.mockResolvedValue({ data: { nonsense: true }, error: null });
    expect((await get()).status).toBe(500);
    rpc.mockRejectedValue(new Error("fetch failed"));
    expect((await get()).status).toBe(500);
    expect(log).not.toHaveBeenCalled();
    log.mockRestore();
  });
});
