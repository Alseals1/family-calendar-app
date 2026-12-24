import { createECDH, randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { sendDueReminders } from "@/lib/reminders/send";
import { anonClient, cleanup, createFamilies, createUser, type Families, type TestUser } from "./helpers/fixtures";
import { runLocalSql } from "./helpers/local-sql";

// The sender end to end, without a push service (T24, #79): a real ticket from Postgres, traded by
// a client with no session for the addresses to wake. The stack is shared, so other runs' devices
// may be claimed too: every assertion is about this run's own addresses. Made-up people and data.

const run = randomUUID();
const address = (name: string) => `https://web.push.apple.com/${run}/${name}`;
const ecdh = createECDH("prime256v1");
ecdh.generateKeys();
const keys = {
  publicKey: ecdh.getPublicKey().toString("base64url"),
  privateKey: Buffer.concat([Buffer.alloc(32), ecdh.getPrivateKey()]).subarray(-32).toString("base64url"),
};

let a: TestUser;
let b: TestUser;
let c: TestUser;
let families: Families;

async function sessionId(user: TestUser): Promise<string> {
  const { data } = await user.client.auth.getSession();
  const payload = data.session?.access_token.split(".")[1] ?? "";
  return (JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as { session_id: string }).session_id;
}

async function addDevice(user: TestUser, name: string) {
  const session = await sessionId(user);
  if (!/^[0-9a-f-]{36}$/.test(session)) throw new Error("No session id");
  runLocalSql(`insert into private.push_devices (user_id, session_id, endpoint) values ('${user.id}', '${session}', '${address(name)}');`);
}

async function addEvent(user: TestUser, visibility: "private" | "family", minutes: number) {
  const start = Date.now() + minutes * 60_000;
  const { error } = await user.client.from("events").insert({
    family_id: families.f1,
    created_by: user.id,
    title: "Hidden title",
    start_time: new Date(start).toISOString(),
    end_time: new Date(start + 3_600_000).toISOString(),
    visibility,
    calendar_type: visibility === "family" ? "family" : "personal",
  });
  if (error) throw error;
}

/** Runs one send with a new ticket and returns this run's addresses that were posted to. */
async function send(status = 201): Promise<string[]> {
  const ticket = runLocalSql("select private.new_reminder_ticket();").trim();
  const posted: string[] = [];
  await sendDueReminders({
    supabase: anonClient(),
    ticket,
    keys,
    subject: "http://localhost:3000",
    testOrigin: null,
    fetch: (async (url: string) => {
      const mine = url.startsWith(address(""));
      if (mine) posted.push(url);
      return new Response(null, { status: mine ? status : 201 });
    }) as unknown as typeof fetch,
  });
  return posted.sort();
}

beforeAll(async () => {
  a = await createUser("send-a");
  b = await createUser("send-b");
  c = await createUser("send-c");
  families = createFamilies({ a: a.id, b: b.id, c: c.id });
  for (const user of [a, b]) {
    const { error } = await user.client.from("reminder_settings").insert({ user_id: user.id, mode: "each" });
    if (error) throw error;
  }
  await addDevice(a, "a");
  await addDevice(b, "b");
});

afterAll(() => {
  cleanup({
    families: families ? [families.f1, families.f2] : [],
    users: [a, b, c].filter(Boolean).map((user) => user.id),
  });
});

describe("the reminder sender", () => {
  it("wakes only the creator for a private event, once", async () => {
    await addEvent(a, "private", 20);
    expect(await send()).toEqual([address("a")]);
    expect(await send()).toEqual([]);
  });

  it("wakes both adults for a family event, and forgets an address that is gone", async () => {
    await addEvent(a, "family", 25);
    expect(await send(410)).toEqual([address("a"), address("b")]);
    await addEvent(b, "family", 28);
    expect(await send()).toEqual([]);
  });

  it("gives a signed-in adult no way to use a ticket, or to read the device list", async () => {
    const ticket = runLocalSql("select private.new_reminder_ticket();").trim();
    const claim = await a.client.rpc("claim_due_reminders", { p_ticket: ticket });
    expect(claim.error?.code).toBe("42501");
    const forget = await a.client.rpc("forget_push_devices", { p_ticket: ticket, p_endpoints: [address("b")] });
    expect(forget.error?.code).toBe("42501");
  });

  it("returns nothing for a made-up ticket", async () => {
    const { data, error } = await anonClient().rpc("claim_due_reminders", { p_ticket: "A".repeat(43) });
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });
});
