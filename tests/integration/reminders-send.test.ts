import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { anonClient, cleanup, createFamilies, createUser, type Families, type TestUser } from "./helpers/fixtures";
import { addEvent, address, chooseEach, newTicket, send, takeTurn, TURN_TIMEOUT_MS } from "./helpers/reminders";

// The sender end to end, without a push service (T24, #79): a real ticket from Postgres, traded by
// a client with no session for the addresses to wake. Made-up people and data on the local stack.

let a: TestUser;
let b: TestUser;
let c: TestUser;
let families: Families;
let endTurn: (() => void) | undefined;

beforeAll(async () => {
  endTurn = await takeTurn();
  a = await createUser("send-a");
  b = await createUser("send-b");
  c = await createUser("send-c");
  families = createFamilies({ a: a.id, b: b.id, c: c.id });
  for (const [user, name] of [[a, "a"], [b, "b"]] as const) {
    await chooseEach(user);
    const { error } = await user.client.rpc("register_push_device", { p_endpoint: address(name), p_time_zone: "UTC" });
    if (error) throw error;
  }
}, TURN_TIMEOUT_MS);

afterAll(() => {
  cleanup({
    families: families ? [families.f1, families.f2] : [],
    users: [a, b, c].filter(Boolean).map((user) => user.id),
  });
  endTurn?.();
});

describe("the reminder sender", () => {
  it("wakes only the creator for a private event, once", async () => {
    await addEvent(a, families.f1, { title: "Hidden title", visibility: "private", minutes: 20 });
    expect(await send()).toEqual([address("a")]);
    expect(await send()).toEqual([]);
  });

  it("wakes both adults for a family event, and forgets an address that is gone", async () => {
    await addEvent(a, families.f1, { title: "Pizza night", visibility: "family", minutes: 25 });
    expect(await send(410)).toEqual([address("a"), address("b")]);
    await addEvent(b, families.f1, { title: "Board games", visibility: "family", minutes: 28 });
    expect(await send()).toEqual([]);
  });

  it("gives a signed-in adult no way to use a ticket", async () => {
    const ticket = newTicket();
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
