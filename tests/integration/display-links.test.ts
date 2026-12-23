import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { toDisplayData } from "@/lib/display/snapshot";
import { anonClient, cleanup, createFamilies, createUser, type Families, type TestUser } from "./helpers/fixtures";
import { runLocalSql } from "./helpers/local-sql";

// Wall display links through PostgREST (T34, #120): A creates a link, a tablet with no session
// reads the Family events with it, and a revoke stops it. C is in another family. Made-up
// people and data on the local stack only.

const sha256Hex = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");
const HOUR = 3_600_000;
const DAY = 24 * HOUR;

let a: TestUser;
let b: TestUser;
let c: TestUser;
let families: Families;
let token = "";
let linkId = "";

function windowNow() {
  const from = new Date();
  from.setUTCHours(0, 0, 0, 0);
  return { p_from: from.toISOString(), p_to: new Date(from.getTime() + 8 * DAY).toISOString() };
}

async function insertEvent(user: TestUser, visibility: "private" | "shared" | "family", title: string) {
  const start = new Date(new Date(windowNow().p_from).getTime() + DAY + 15 * HOUR);
  const { error } = await user.client.from("events").insert({
    family_id: families.f1,
    created_by: user.id,
    title,
    start_time: start.toISOString(),
    end_time: new Date(start.getTime() + HOUR).toISOString(),
    visibility,
    calendar_type: visibility === "family" ? "family" : "personal",
  });
  if (error) throw error;
}

beforeAll(async () => {
  a = await createUser("display-a");
  b = await createUser("display-b");
  c = await createUser("display-c");
  families = createFamilies({ a: a.id, b: b.id, c: c.id });
  await insertEvent(a, "family", "Pizza night");
  await insertEvent(a, "private", "Hidden A private");
  await insertEvent(a, "shared", "Hidden A shared");
  await insertEvent(b, "private", "Hidden B private");
  await insertEvent(b, "shared", "Hidden B shared");
});

afterAll(() => {
  cleanup({
    families: families ? [families.f1, families.f2] : [],
    users: [a, b, c].filter(Boolean).map((user) => user.id),
  });
});

describe("display links", () => {
  it("returns the token once and stores only its sha256", async () => {
    const { data, error } = await a.client.rpc("create_display_link", { p_label: "Kitchen" });
    expect(error).toBeNull();
    expect(data).toMatch(/^[A-Za-z0-9_-]{43}$/);
    token = data as string;

    // No client can read token_hash, so this one check reads the row as the local superuser.
    const row = runLocalSql(`select to_jsonb(l)::text from public.display_links l where l.family_id = '${families.f1}';`);
    expect(JSON.parse(row).token_hash).toBe(sha256Hex(token));
    expect(row).not.toContain(token);
  });

  it("lists the link to both adults, without the hash", async () => {
    for (const user of [a, b]) {
      const { data, error } = await user.client.from("display_links").select("id, label, created_by, last_seen_at");
      expect(error).toBeNull();
      expect(data).toEqual([{ id: expect.any(String), label: "Kitchen", created_by: a.id, last_seen_at: null }]);
      linkId = data?.[0].id as string;
    }
    const hash = await a.client.from("display_links").select("token_hash");
    expect(hash.data).toBeNull();
    expect(hash.error?.code).toBe("42501");
  });

  it("gives a client with no session the Family event and nothing Private or Shared", async () => {
    const { data, error } = await anonClient().rpc("display_snapshot", { p_token: token, ...windowNow() });
    expect(error).toBeNull();
    const titles = (data as { events: { title: string }[] }).events.map((event) => event.title);
    expect(titles).toEqual(["Pizza night"]);
    expect(JSON.stringify(data)).not.toContain("Hidden");
  });

  it("expands a weekly Family series from the real answer (T21)", async () => {
    const { p_from, p_to } = windowNow();
    const start = new Date(new Date(p_from).getTime() - 7 * DAY + 10 * HOUR);
    const { error } = await b.client.from("events").insert({
      family_id: families.f1,
      created_by: b.id,
      title: "Swim lesson",
      start_time: start.toISOString(),
      end_time: new Date(start.getTime() + HOUR).toISOString(),
      visibility: "family",
      calendar_type: "family",
      repeat_rule: "weekly",
      repeat_time_zone: "UTC",
    });
    expect(error).toBeNull();
    const { data } = await anonClient().rpc("display_snapshot", { p_token: token, p_from, p_to });
    const { members, events } = toDisplayData(data, { start: new Date(p_from), end: new Date(p_to) });
    expect(members.map((m) => m.name)).toEqual(["Alex", "Sam", "Kid One"]);
    expect(events.filter((e) => e.title === "Swim lesson").map((e) => e.occurrenceDate)).toEqual([
      p_from.slice(0, 10),
      new Date(new Date(p_from).getTime() + 7 * DAY).toISOString().slice(0, 10),
    ]);
  });

  it("refuses a signed-in caller and a window far from now", async () => {
    const signedIn = await a.client.rpc("display_snapshot", { p_token: token, ...windowNow() });
    expect(signedIn.error?.code).toBe("42501");
    const far = await anonClient().rpc("display_snapshot", {
      p_token: token,
      p_from: "2026-01-01T00:00:00Z",
      p_to: "2026-01-08T00:00:00Z",
    });
    expect(far.data).toBeNull();
    expect(far.error?.message).toBe("display_window_invalid");
  });

  it("hides the link from another family, who cannot revoke it", async () => {
    const { data, error } = await c.client.from("display_links").select("id");
    expect(error).toBeNull();
    expect(data).toEqual([]);
    const revoke = await c.client.rpc("revoke_display_link", { p_id: linkId });
    expect(revoke.error?.message).toBe("display_link_not_found");
    const still = await anonClient().rpc("display_snapshot", { p_token: token, ...windowNow() });
    expect(still.data).not.toBeNull();
  });

  it("returns null after the other adult revokes the link", async () => {
    const revoke = await b.client.rpc("revoke_display_link", { p_id: linkId });
    expect(revoke.error).toBeNull();
    const { data, error } = await anonClient().rpc("display_snapshot", { p_token: token, ...windowNow() });
    expect(error).toBeNull();
    expect(data).toBeNull();
  });
});
