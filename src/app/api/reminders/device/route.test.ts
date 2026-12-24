// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc }) }));

import { POST } from "./route";

const VALID = { endpoint: "https://web.push.apple.com/abc", timeZone: "America/New_York" };

function post(body: unknown, origin: string | null = "http://localhost:3000") {
  const headers = new Headers({ host: "localhost:3000" });
  if (origin) headers.set("origin", origin);
  return POST(new Request("http://localhost:3000/api/reminders/device", { method: "POST", body: JSON.stringify(body), headers }));
}

beforeEach(() => {
  rpc.mockReset();
  rpc.mockResolvedValue({ data: true, error: null });
});

describe("POST /api/reminders/device", () => {
  it("refreshes the device and says whether it is on", async () => {
    const response = await post(VALID);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ on: true });
    expect(rpc).toHaveBeenCalledWith("refresh_push_device", { p_endpoint: VALID.endpoint, p_time_zone: VALID.timeZone });
    rpc.mockResolvedValue({ data: false, error: null });
    expect(await (await post(VALID)).json()).toEqual({ on: false });
  });

  it("is off when the database refuses", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "x" } });
    expect(await (await post(VALID)).json()).toEqual({ on: false });
  });

  it("refuses another site and a bad address or time zone", async () => {
    expect((await post(VALID, "https://example.test")).status).toBe(403);
    expect((await post(VALID, null)).status).toBe(403);
    expect((await post({ ...VALID, endpoint: "https://example.test/x" })).status).toBe(400);
    expect((await post({ ...VALID, timeZone: "Mars/Base" })).status).toBe(400);
    expect((await post(null)).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });
});
