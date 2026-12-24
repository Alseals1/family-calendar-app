// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

const { pending } = vi.hoisted(() => ({ pending: vi.fn() }));
vi.mock("@/lib/reminders/pending", () => ({ getPendingReminders: pending }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ mine: true }) }));

import { POST } from "./route";

function post(body: string, origin: string | null = "http://localhost:3000") {
  const headers = new Headers({ host: "localhost:3000" });
  if (origin) headers.set("origin", origin);
  return POST(new Request("http://localhost:3000/api/reminders/pending", { method: "POST", body, headers }));
}

const NOTE = { title: "Soccer practice, 4:00 PM", tag: "a:single", url: "/home" };

beforeEach(() => {
  pending.mockReset();
  pending.mockResolvedValue([NOTE]);
});

describe("POST /api/reminders/pending", () => {
  it("answers with the caller's own notifications, never cached", async () => {
    const response = await post(JSON.stringify({ timeZone: "America/New_York" }));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(await response.json()).toEqual({ notifications: [NOTE] });
    expect(pending).toHaveBeenCalledWith({ mine: true }, "America/New_York", expect.any(Date));
  });

  it("refuses another site, before it takes any alert", async () => {
    for (const origin of [null, "https://example.test"]) {
      expect((await post(JSON.stringify({ timeZone: "UTC" }), origin)).status).toBe(403);
    }
    expect(pending).not.toHaveBeenCalled();
  });

  it("refuses a missing or unknown time zone, before it takes any alert", async () => {
    for (const body of ["", "null", "{}", JSON.stringify({ timeZone: "Mars/Base" })]) {
      expect((await post(body)).status).toBe(400);
    }
    expect(pending).not.toHaveBeenCalled();
  });

  it("answers 500 with no detail when the read fails", async () => {
    pending.mockRejectedValue(new Error("secret detail"));
    const response = await post(JSON.stringify({ timeZone: "UTC" }));
    expect(response.status).toBe(500);
    expect(await response.text()).not.toContain("secret detail");
  });
});
