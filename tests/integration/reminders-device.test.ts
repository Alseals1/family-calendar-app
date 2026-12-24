import { randomBytes } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getPendingReminders } from "@/lib/reminders/pending";
import { anonClient, cleanup, createFamilies, createUser, type Families, type TestClient, type TestUser } from "./helpers/fixtures";
import { addEvent, address, chooseEach, send, takeTurn, TURN_TIMEOUT_MS } from "./helpers/reminders";

// A device follows its adult's sign-in (T24, #79, criteria 6, 10, 15 and 17), with real sessions on
// the local stack. "The browser" here is one push address; signing in and out changes its session.

const TZ = "America/New_York";
const BROWSER = address("browser");
let password = randomBytes(18).toString("base64url");

let a: TestUser;
let b: TestUser;
let c: TestUser;
let families: Families;
let endTurn: (() => void) | undefined;

async function signIn(user: TestUser, secret: string): Promise<TestClient> {
  const client = anonClient();
  const { error } = await client.auth.signInWithPassword({ email: user.email, password: secret });
  if (error) throw error;
  return client;
}

/** What opening the app does (ReminderSync). */
async function openApp(client: TestClient): Promise<boolean | null> {
  const { data, error } = await client.rpc("refresh_push_device", { p_endpoint: BROWSER, p_time_zone: TZ });
  if (error) throw error;
  return data;
}

const titles = async (client: TestClient) => (await getPendingReminders(client, TZ, new Date())).map((n) => n.title);

beforeAll(async () => {
  endTurn = await takeTurn();
  a = await createUser("device-a");
  b = await createUser("device-b");
  c = await createUser("device-c");
  families = createFamilies({ a: a.id, b: b.id, c: c.id });
  const { error } = await a.client.auth.updateUser({ password });
  if (error) throw error;
  await chooseEach(a);
  await chooseEach(b);
}, TURN_TIMEOUT_MS);

afterAll(() => {
  cleanup({
    families: families ? [families.f1, families.f2] : [],
    users: [a, b, c].filter(Boolean).map((user) => user.id),
  });
  endTurn?.();
});

describe("a device and its adult", () => {
  let browser: TestClient;

  it("shows its own adult's alert, and only that", async () => {
    browser = await signIn(a, password);
    const on = await browser.rpc("register_push_device", { p_endpoint: BROWSER, p_time_zone: TZ });
    expect(on.error).toBeNull();
    const other = await b.client.rpc("register_push_device", { p_endpoint: address("b"), p_time_zone: TZ });
    expect(other.error).toBeNull();

    await addEvent(a, families.f1, { title: "Soccer practice", visibility: "family", minutes: 20 });
    await addEvent(a, families.f1, { title: "Hidden A", visibility: "private", minutes: 21 });
    await addEvent(b, families.f1, { title: "Hidden B", visibility: "private", minutes: 22 });
    await addEvent(b, families.f1, { title: "Hidden B shared", visibility: "shared", minutes: 23 });
    expect(await send()).toEqual([address("b"), BROWSER].sort());

    const forA = await getPendingReminders(browser, TZ, new Date());
    expect(forA.map((n) => n.title.replace(/, .*$/, "")).sort()).toEqual(["Private event", "Soccer practice"]);
    expect(JSON.stringify(forA)).not.toContain("Hidden");
    expect(await titles(browser)).toEqual([]);

    const forB = await getPendingReminders(b.client, TZ, new Date());
    expect(forB.map((n) => n.title.replace(/, .*$/, "")).sort()).toEqual(["Hidden B shared", "Private event", "Soccer practice"]);
    expect(JSON.stringify(forB)).not.toContain("Hidden A");
  });

  it("is not woken after signing out", async () => {
    expect((await browser.auth.signOut({ scope: "local" })).error).toBeNull();
    await addEvent(a, families.f1, { title: "While signed out", visibility: "private", minutes: 20 });
    expect(await send()).toEqual([]);
  });

  it("stays quiet when the other adult signs in there", async () => {
    expect(await openApp(b.client)).toBe(false);
    expect(await send()).toEqual([]);
  });

  it("resumes when the same adult signs in there, with nothing old", async () => {
    browser = await signIn(a, password);
    expect(await openApp(browser)).toBe(true);
    // Not alerted while signed out, still ahead: it alerts now, once.
    expect(await send()).toEqual([BROWSER]);
    expect(await titles(browser)).toHaveLength(1);
    expect(await send()).toEqual([]);
  });

  it("stays on after a password change", async () => {
    password = randomBytes(18).toString("base64url");
    expect((await browser.auth.updateUser({ password })).error).toBeNull();
    expect(await openApp(browser)).toBe(true);
    await addEvent(a, families.f1, { title: "After the change", visibility: "private", minutes: 20 });
    expect(await send()).toEqual([BROWSER]);
  });

  it("pauses when the adult logs out on another device, and resumes after logging in here again", async () => {
    const laptop = await signIn(a, password);
    // No scope, as logOut() calls it: this ends every session of the adult, not only the laptop's.
    expect((await laptop.auth.signOut()).error).toBeNull();
    await addEvent(a, families.f1, { title: "After the laptop", visibility: "private", minutes: 20 });
    expect(await send()).toEqual([]);

    browser = await signIn(a, password);
    expect(await openApp(browser)).toBe(true);
    expect(await send()).toEqual([BROWSER]);
    expect(await titles(browser)).toHaveLength(1);
  });

  it("stops when it is turned off", async () => {
    expect((await browser.rpc("remove_push_device", { p_endpoint: BROWSER })).error).toBeNull();
    await addEvent(a, families.f1, { title: "After turning off", visibility: "private", minutes: 20 });
    expect(await send()).toEqual([]);
    expect(await titles(browser)).toEqual([]);
  });
});
