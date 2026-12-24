// @vitest-environment node
import { createECDH } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Database } from "@/types/database";
import { sendDueReminders } from "./send";

const ecdh = createECDH("prime256v1");
ecdh.generateKeys();
const keys = {
  publicKey: ecdh.getPublicKey().toString("base64url"),
  privateKey: Buffer.concat([Buffer.alloc(32), ecdh.getPrivateKey()]).subarray(-32).toString("base64url"),
};
const TICKET = "t".repeat(43);
const APPLE = "https://web.push.apple.com/one";
const GOOGLE = "https://fcm.googleapis.com/fcm/send/two";

function setup(endpoints: string[], reply: (url: string) => Response | Promise<Response>) {
  const rpc = vi.fn(async (name: string) => ({ data: name === "claim_due_reminders" ? endpoints : null, error: null }));
  const fetchFake = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    void init;
    return reply(String(url));
  });
  const run = () =>
    sendDueReminders({
      supabase: { rpc } as unknown as SupabaseClient<Database>,
      ticket: TICKET,
      keys,
      subject: "https://family.example.test",
      testOrigin: null,
      fetch: fetchFake as unknown as typeof fetch,
    });
  return { rpc, fetchFake, run };
}

const created = () => new Response(null, { status: 201 });

afterEach(() => vi.restoreAllMocks());

describe("sendDueReminders", () => {
  it("claims first, then sends each address one empty, signed, urgent push", async () => {
    const { rpc, fetchFake, run } = setup([APPLE, GOOGLE], created);
    expect(await run()).toEqual({ sent: 2, gone: 0, failed: 0 });
    expect(rpc.mock.calls).toEqual([["claim_due_reminders", { p_ticket: TICKET }]]);
    expect(fetchFake.mock.calls.map(([url]) => url)).toEqual([APPLE, GOOGLE]);
    const init = fetchFake.mock.calls[0][1] as RequestInit;
    expect(init).toMatchObject({ method: "POST", redirect: "error", cache: "no-store" });
    expect(init.body).toBeUndefined();
    expect(init.signal).toBeInstanceOf(AbortSignal);
    const headers = new Headers(init.headers);
    expect(headers.get("ttl")).toBe("14400");
    expect(headers.get("urgency")).toBe("high");
    expect(headers.get("topic")).toBe("reminders");
    expect(headers.get("authorization")).toMatch(/^vapid t=.+, k=.+$/);
  });

  it("sends nothing when the ticket gives nothing, or the claim fails", async () => {
    const empty = setup([], created);
    expect(await empty.run()).toEqual({ sent: 0, gone: 0, failed: 0 });
    expect(empty.fetchFake).not.toHaveBeenCalled();
    const failing = setup([APPLE], created);
    failing.rpc.mockResolvedValue({ data: null, error: { message: "x" } } as never);
    expect(await failing.run()).toEqual({ sent: 0, gone: 0, failed: 0 });
    expect(failing.fetchFake).not.toHaveBeenCalled();
  });

  it("forgets addresses that are gone (404, 410) or not a push service, which it never calls", async () => {
    const inside = "http://127.0.0.1:54321/rest/v1/";
    const { rpc, fetchFake, run } = setup([APPLE, GOOGLE, inside], (url) => new Response(null, { status: url === APPLE ? 410 : 404 }));
    expect(await run()).toEqual({ sent: 0, gone: 3, failed: 0 });
    expect(fetchFake.mock.calls.map(([url]) => url)).not.toContain(inside);
    const [name, args] = rpc.mock.calls[1] as unknown as [string, { p_ticket: string; p_endpoints: string[] }];
    expect(name).toBe("forget_push_devices");
    expect(args.p_ticket).toBe(TICKET);
    expect(args.p_endpoints.sort()).toEqual([APPLE, GOOGLE, inside].sort());
  });

  it("does not retry a failure, a redirect or a timeout, and keeps the address", async () => {
    for (const reply of [
      () => new Response(null, { status: 500 }),
      () => new Response(null, { status: 429 }),
      () => Promise.reject(new TypeError("redirect")),
      () => Promise.reject(new DOMException("timed out", "TimeoutError")),
    ]) {
      const { rpc, fetchFake, run } = setup([APPLE], reply);
      expect(await run()).toEqual({ sent: 0, gone: 0, failed: 1 });
      expect(fetchFake).toHaveBeenCalledTimes(1);
      expect(rpc).toHaveBeenCalledTimes(1);
    }
  });

  it("sends in groups of 20", async () => {
    let open = 0;
    let most = 0;
    const many = Array.from({ length: 45 }, (_, i) => `https://web.push.apple.com/${i}`);
    const { fetchFake, run } = setup(many, async () => {
      open += 1;
      most = Math.max(most, open);
      await new Promise((resolve) => setTimeout(resolve, 1));
      open -= 1;
      return created();
    });
    expect(await run()).toEqual({ sent: 45, gone: 0, failed: 0 });
    expect(fetchFake).toHaveBeenCalledTimes(45);
    expect(most).toBe(20);
  });

  it("logs counts only, never an address or the ticket", async () => {
    const log = vi.spyOn(console, "info").mockImplementation(() => {});
    await setup([APPLE], () => new Response(null, { status: 410 })).run();
    const text = JSON.stringify(log.mock.calls);
    expect(text).toContain("1");
    expect(text).not.toContain("push.apple.com");
    expect(text).not.toContain(TICKET);
  });
});
