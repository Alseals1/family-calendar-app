import { beforeAll, describe, expect, it } from "vitest";
import { createFamilies, createUser, type Families, type TestUser } from "./helpers/fixtures";

// T17: preferences, own profile and family rename through supabase-js against local Supabase.
// A and B are adults of F1 (A owns it), C is the adult of F2.

let a: TestUser;
let b: TestUser;
let c: TestUser;
let families: Families;

beforeAll(async () => {
  [a, b, c] = await Promise.all([createUser("settings-a"), createUser("settings-b"), createUser("settings-c")]);
  families = createFamilies({ a: a.id, b: b.id, c: c.id });
});

describe("preferences", () => {
  it("a new user reads the defaults through the RPC", async () => {
    const { data, error } = await a.client.rpc("get_my_preferences");
    expect(error).toBeNull();
    expect(data).toEqual([{ week_starts_on: 0, default_view: "month" }]);
  });

  it("A updates and reads their own preferences", async () => {
    const { data, error } = await a.client
      .from("profiles")
      .update({ week_starts_on: 1, default_view: "agenda" })
      .eq("id", a.id)
      .select("id");
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    const read = await a.client.rpc("get_my_preferences");
    expect(read.data).toEqual([{ week_starts_on: 1, default_view: "agenda" }]);
  });

  it("refuses a value the checks do not allow", async () => {
    const week = await a.client.from("profiles").update({ week_starts_on: 2 }).eq("id", a.id).select("id");
    expect(week.error?.code).toBe("23514");
    const view = await a.client.from("profiles").update({ default_view: "day" }).eq("id", a.id).select("id");
    expect(view.error?.code).toBe("23514");
  });

  it("B, A's spouse, cannot read A's preferences but can read A's name", async () => {
    const prefs = await b.client.from("profiles").select("week_starts_on").eq("id", a.id);
    expect(prefs.error?.code).toBe("42501");
    const view = await b.client.from("profiles").select("default_view").eq("id", a.id);
    expect(view.error?.code).toBe("42501");
    const name = await b.client.from("profiles").select("id, full_name").eq("id", a.id);
    expect(name.error).toBeNull();
    expect(name.data).toHaveLength(1);
  });

  it("B's RPC returns B's own defaults, never A's", async () => {
    const { data } = await b.client.rpc("get_my_preferences");
    expect(data).toEqual([{ week_starts_on: 0, default_view: "month" }]);
  });

  it("B and C cannot update A's preferences (0 rows), and A's values stay", async () => {
    for (const other of [b, c]) {
      const { data, error } = await other.client
        .from("profiles")
        .update({ week_starts_on: 0, default_view: "week" })
        .eq("id", a.id)
        .select("id");
      expect(error).toBeNull();
      expect(data).toEqual([]);
    }
    const read = await a.client.rpc("get_my_preferences");
    expect(read.data).toEqual([{ week_starts_on: 1, default_view: "agenda" }]);
  });

  it("a signed-out visitor cannot call the RPC", async () => {
    const { anonClient } = await import("./helpers/fixtures");
    const { error } = await anonClient().rpc("get_my_preferences");
    expect(error?.code).toBe("42501");
  });
});

describe("own profile and family rename", () => {
  it("A updates their own member_name, and B cannot change A's", async () => {
    const own = await a.client
      .from("family_members")
      .update({ member_name: "Alex Renamed" })
      .eq("user_id", a.id)
      .eq("member_type", "adult")
      .select("id");
    expect(own.error).toBeNull();
    expect(own.data).toHaveLength(1);

    const other = await b.client
      .from("family_members")
      .update({ member_name: "Hijacked" })
      .eq("user_id", a.id)
      .eq("member_type", "adult")
      .select("id");
    expect(other.data ?? []).toEqual([]);
    const read = await b.client.from("family_members").select("member_name").eq("user_id", a.id).single();
    expect(read.data?.member_name).toBe("Alex Renamed");
  });

  it("the owner renames the family; a non-owner adult changes nothing", async () => {
    const owner = await a.client.from("families").update({ name: "Renamed Family" }).eq("id", families.f1).select("id");
    expect(owner.error).toBeNull();
    expect(owner.data).toHaveLength(1);

    const nonOwner = await b.client.from("families").update({ name: "Nope" }).eq("id", families.f1).select("id");
    expect(nonOwner.data ?? []).toEqual([]);
    const read = await a.client.from("families").select("name").eq("id", families.f1).single();
    expect(read.data?.name).toBe("Renamed Family");
  });
});
