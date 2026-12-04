import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listAssignableMembers } from "@/lib/events/members";
import {
  anonClient,
  cleanup,
  createFamilies,
  createUser,
  type Families,
  type TestUser,
} from "./helpers/fixtures";

// T12: the members an event can be assigned to, as real signed-in local users.
// A and B are the adults of F1 (child K1, "Kid One"); C is the adult of F2.

let a: TestUser;
let b: TestUser;
let c: TestUser;
let families: Families;

beforeAll(async () => {
  [a, b, c] = await Promise.all([createUser("members-a"), createUser("members-b"), createUser("members-c")]);
  families = createFamilies({ a: a.id, b: b.id, c: c.id });
});

afterAll(() => {
  if (!families) return;
  cleanup({ families: [families.f1, families.f2], users: [a.id, b.id, c.id] });
});

describe("listAssignableMembers", () => {
  it("gives an adult their family's adults and children, adults first", async () => {
    const members = await listAssignableMembers(a.client);
    expect(members.map((m) => [m.member_name, m.member_type])).toEqual([
      ["Alex", "adult"],
      ["Sam", "adult"],
      ["Kid One", "child"],
    ]);
    expect(members.find((m) => m.member_name === "Kid One")).toMatchObject({
      id: families.k1,
      user_id: null,
      calendar_color: "#3c4d5e",
    });
  });

  it("gives the other adult of the family the same list", async () => {
    const members = await listAssignableMembers(b.client);
    expect(members.map((m) => m.member_name)).toEqual(["Alex", "Sam", "Kid One"]);
  });

  it("gives an adult of another family none of F1's members", async () => {
    const members = await listAssignableMembers(c.client);
    expect(members.map((m) => m.member_name)).toEqual(["Jordan"]);
  });

  it("gives a visitor who is not signed in nothing", async () => {
    expect(await listAssignableMembers(anonClient())).toEqual([]);
  });
});
