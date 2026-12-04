import { createHash } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { anonClient, cleanup, createUser, type TestUser } from "./helpers/fixtures";

// create_invitation and accept_invitation through PostgREST with real JWTs (T08).
// Made-up users only. The owner creates a family and invites bob; carol is not invited.

let owner: TestUser;
let bob: TestUser;
let carol: TestUser;
let familyId: string;
let token: string;

const sha256Hex = (value: string) => createHash("sha256").update(value, "utf8").digest("hex");

beforeAll(async () => {
  owner = await createUser("owner");
  bob = await createUser("bob");
  carol = await createUser("carol");
  const family = await owner.client.rpc("create_family", {
    family_name: "Integration Invite Family",
    display_name: "Owner",
    color: "#2563eb",
  });
  if (family.error) throw family.error;
  familyId = family.data;
});

afterAll(() => {
  const users = [owner, bob, carol].filter(Boolean).map((user) => user.id);
  cleanup({ families: familyId ? [familyId] : [], users });
});

describe("create_invitation", () => {
  it("returns a 64-hex token for the invited email", async () => {
    const { data, error } = await owner.client.rpc("create_invitation", { email: bob.email });
    expect(error).toBeNull();
    expect(data).toMatch(/^[0-9a-f]{64}$/);
    token = data as string;
  });

  it("lets the owner read the hash, never the raw token", async () => {
    const { data, error } = await owner.client
      .from("family_invitations")
      .select("*")
      .eq("family_id", familyId);
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    expect(data?.[0].invitation_token_hash).toBe(sha256Hex(token));
    expect(JSON.stringify(data)).not.toContain(token);
  });

  it("refuses a caller with no session", async () => {
    const { data, error } = await anonClient().rpc("create_invitation", { email: bob.email });
    expect(data).toBeNull();
    expect(error).not.toBeNull();
  });

  it("refuses a direct insert into family_invitations", async () => {
    const { error } = await owner.client.from("family_invitations").insert({
      family_id: familyId,
      invited_email: carol.email,
      invited_by: owner.id,
      invitation_token_hash: sha256Hex("made-up"),
    });
    expect(error).not.toBeNull();
  });
});

describe("accept_invitation", () => {
  it("refuses someone signed in with another email", async () => {
    const { data, error } = await carol.client.rpc("accept_invitation", {
      token,
      display_name: "Carol",
      color: "#16a34a",
    });
    expect(data).toBeNull();
    expect(error?.code).toBe("P0001");
    expect(error?.message).toBe("invitation_wrong_email");
  });

  it("refuses a caller with no session", async () => {
    const { data, error } = await anonClient().rpc("accept_invitation", {
      token,
      display_name: "Anon",
      color: "#16a34a",
    });
    expect(data).toBeNull();
    expect(error).not.toBeNull();
  });

  it("lets the invited user join, and both adults then see each other", async () => {
    const { data, error } = await bob.client.rpc("accept_invitation", {
      token,
      display_name: "Bob",
      color: "#16a34a",
    });
    expect(error).toBeNull();
    expect(data).toBe(familyId);

    for (const viewer of [owner, bob]) {
      const members = await viewer.client
        .from("family_members")
        .select("user_id")
        .eq("family_id", familyId)
        .eq("member_type", "adult");
      expect(members.error).toBeNull();
      expect(members.data?.map((m) => m.user_id).sort()).toEqual([owner.id, bob.id].sort());
    }
  });

  it("refuses the same link a second time", async () => {
    const { error } = await bob.client.rpc("accept_invitation", {
      token,
      display_name: "Bob",
      color: "#16a34a",
    });
    expect(error?.message).toBe("invitation_used");
  });
});
