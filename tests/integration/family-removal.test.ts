import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  anonClient,
  cleanup,
  createFamilies,
  createUser,
  type Families,
  type TestUser,
} from "./helpers/fixtures";
import { runLocalSql } from "./helpers/local-sql";

// remove_member and leave_family through PostgREST and Storage with real JWTs (T09).
// A owns F1 with adult B and child K1; C is in F2. Made-up people and bytes only.

const BUCKET = "avatars";
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

let a: TestUser;
let b: TestUser;
let c: TestUser;
let families: Families;
let aMemberId: string;
let avatarPath: string;

async function addPrivateEvent(user: TestUser, title: string) {
  const { error } = await user.client.from("events").insert({
    family_id: families.f1,
    created_by: user.id,
    title,
    start_time: "2030-01-01T10:00:00Z",
    end_time: "2030-01-01T11:00:00Z",
    visibility: "private",
    calendar_type: "personal",
  });
  if (error) throw error;
}

beforeAll(async () => {
  a = await createUser("alex");
  b = await createUser("sam");
  c = await createUser("jordan");
  families = createFamilies({ a: a.id, b: b.id, c: c.id });
  avatarPath = `${families.f1}/removal.png`;
  const own = await a.client
    .from("family_members")
    .select("id")
    .eq("user_id", a.id)
    .single();
  if (own.error) throw own.error;
  aMemberId = own.data.id;
  const upload = await a.client.storage
    .from(BUCKET)
    .upload(avatarPath, PNG_BYTES, { contentType: "image/png" });
  if (upload.error) throw upload.error;
});

afterAll(async () => {
  if (a) await a.client.storage.from(BUCKET).remove([avatarPath]);
  const users = [a, b, c].filter(Boolean).map((user) => user.id);
  cleanup({ families: families ? [families.f1, families.f2] : [], users });
});

describe("remove_member", () => {
  it("refuses a non-owner removing the owner", async () => {
    const { data, error } = await b.client.rpc("remove_member", { member_id: aMemberId });
    expect(data).toBeNull();
    expect(error?.code).toBe("42501");
    expect(error?.message).toBe("not_family_owner");
  });

  it("refuses a caller with no session", async () => {
    const { data, error } = await anonClient().rpc("remove_member", { member_id: aMemberId });
    expect(data).toBeNull();
    expect(error).not.toBeNull();
  });

  it("refuses the owner removing a child, with member_not_adult", async () => {
    const { error } = await a.client.rpc("remove_member", { member_id: families.k1 });
    expect(error?.message).toBe("member_not_adult");
  });

  it("deletes the removed adult's private event, as local SQL sees it", async () => {
    // B (an adult of F1 in the fixtures) writes a private event, then A removes B.
    const title = `Integration private ${randomUUID()}`;
    await addPrivateEvent(b, title);
    const seen = runLocalSql(`select count(*) from public.events where title = '${title}';`).trim();
    expect(seen).toBe("1");

    const member = await b.client.from("family_members").select("id").eq("user_id", b.id).single();
    expect(member.error).toBeNull();
    const removed = await a.client.rpc("remove_member", { member_id: member.data?.id as string });
    expect(removed.error).toBeNull();

    const after = runLocalSql(`select count(*) from public.events where title = '${title}';`).trim();
    expect(after).toBe("0");
    const stillThere = runLocalSql(
      `select count(*) from public.family_members where user_id = '${b.id}';`,
    ).trim();
    expect(stillThere).toBe("0");
  });
});

describe("leave_family", () => {
  it("lets an adult leave, and then they read nothing of the family", async () => {
    // Put B back into F1 as an adult with a private event, with local SQL (fixtures only).
    runLocalSql(`
      insert into public.family_members (family_id, user_id, member_name, member_type, calendar_color)
      values ('${families.f1}', '${b.id}', 'Sam', 'adult', '#2b3c4d');
    `);
    await addPrivateEvent(b, "Integration leave event");

    const visible = await b.client.storage.from(BUCKET).list(families.f1);
    expect(visible.error).toBeNull();
    expect(visible.data?.length).toBeGreaterThan(0);

    const left = await b.client.rpc("leave_family");
    expect(left.error).toBeNull();

    const events = await b.client.from("events").select("id");
    expect(events.error).toBeNull();
    expect(events.data).toEqual([]);
    const listed = await b.client.storage.from(BUCKET).list(families.f1);
    expect(listed.data ?? []).toEqual([]);

    const members = await a.client
      .from("family_members")
      .select("user_id")
      .eq("family_id", families.f1)
      .eq("member_type", "adult");
    expect(members.error).toBeNull();
    expect(members.data?.map((m) => m.user_id)).toEqual([a.id]);

    const gone = runLocalSql(
      `select count(*) from public.events where title = 'Integration leave event';`,
    ).trim();
    expect(gone).toBe("0");
  });

  it("refuses someone who is no longer in a family", async () => {
    const { error } = await b.client.rpc("leave_family");
    expect(error?.code).toBe("42501");
    expect(error?.message).toBe("not_family_adult");
  });

  it("refuses a caller with no session", async () => {
    const { error } = await anonClient().rpc("leave_family");
    expect(error).not.toBeNull();
  });

  it("deletes the family when its only adult leaves, and leaves other families alone", async () => {
    const { error } = await a.client.rpc("leave_family");
    expect(error).toBeNull();
    const f1 = runLocalSql(`select count(*) from public.families where id = '${families.f1}';`).trim();
    expect(f1).toBe("0");
    const kids = runLocalSql(
      `select count(*) from public.family_members where family_id = '${families.f1}';`,
    ).trim();
    expect(kids).toBe("0");
    const f2 = runLocalSql(`select count(*) from public.families where id = '${families.f2}';`).trim();
    expect(f2).toBe("1");
  });
});
