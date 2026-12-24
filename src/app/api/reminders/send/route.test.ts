// @vitest-environment node
import { createECDH } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { send, anon } = vi.hoisted(() => ({
  send: vi.fn(async () => ({ sent: 1, gone: 0, failed: 0 })),
  anon: vi.fn(() => ({ anon: true })),
}));
vi.mock("@/lib/reminders/send", () => ({ sendDueReminders: send }));
vi.mock("@/lib/supabase/anon", () => ({ createAnonClient: anon }));

import { POST } from "./route";

const TICKET = "t".repeat(43);

function post(body: string) {
  return POST(new Request("http://localhost:3000/api/reminders/send", { method: "POST", body }));
}

beforeEach(() => {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  vi.stubEnv("PUSH_PUBLIC_KEY", ecdh.getPublicKey().toString("base64url"));
  vi.stubEnv("PUSH_PRIVATE_KEY", Buffer.concat([Buffer.alloc(32), ecdh.getPrivateKey()]).subarray(-32).toString("base64url"));
  vi.stubEnv("NEXT_PUBLIC_SITE_URL", "https://family.example.test");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

async function expectEmpty(response: Response, status: number) {
  expect(response.status).toBe(status);
  expect(await response.text()).toBe("");
  expect(response.headers.get("cache-control")).toBe("no-store");
}

describe("POST /api/reminders/send", () => {
  it("sends with a well-formed ticket and says nothing about what it did", async () => {
    await expectEmpty(await post(JSON.stringify({ ticket: TICKET })), 204);
    expect(send).toHaveBeenCalledWith(
      expect.objectContaining({ ticket: TICKET, subject: "https://family.example.test", testOrigin: null }),
    );
  });

  it("answers 503 without push keys, before the ticket is claimed", async () => {
    vi.stubEnv("PUSH_PRIVATE_KEY", "");
    await expectEmpty(await post(JSON.stringify({ ticket: TICKET })), 503);
    expect(send).not.toHaveBeenCalled();
    expect(anon).not.toHaveBeenCalled();
  });

  it("answers 400 to anything that is not a ticket", async () => {
    for (const body of ["", "x", "null", "[]", "{}", JSON.stringify({ ticket: "short" }), JSON.stringify({ ticket: `${TICKET}=` })]) {
      await expectEmpty(await post(body), 400);
    }
    expect(send).not.toHaveBeenCalled();
  });
});
