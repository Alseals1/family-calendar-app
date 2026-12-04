import { beforeEach, describe, expect, it, vi } from "vitest";
import { MEMBER_ERRORS } from "@/lib/copy";
import { FAMILY_PATH, ONBOARDING_PATH } from "@/lib/auth/redirects";

// leaveFamily (T09, F1): the action acts on the case the person confirmed, never on a newer one.

const revalidatePath = vi.fn();
const redirect = vi.fn((path: string) => {
  throw new Error(`NEXT_REDIRECT ${path}`);
});
vi.mock("next/cache", () => ({ revalidatePath: (path: string) => revalidatePath(path) }));
vi.mock("next/navigation", () => ({ redirect: (path: string) => redirect(path) }));

const ME = "00000000-0000-4000-8000-0000000000a1";
const OTHER = "00000000-0000-4000-8000-0000000000b2";
const FAMILY = "00000000-0000-4000-8000-0000000000f1";

type Result = { data: unknown; error: unknown };
type Chain = {
  select: () => Chain;
  eq: () => Chain;
  maybeSingle: () => Promise<Result>;
  then: PromiseLike<Result>["then"];
};

function chain(result: Result): Chain {
  const self: Chain = {
    select: () => self,
    eq: () => self,
    maybeSingle: () => Promise.resolve(result),
    then: (onfulfilled, onrejected) => Promise.resolve(result).then(onfulfilled, onrejected),
  };
  return self;
}

const rpc = vi.fn();
const storageList = vi.fn();
const storageRemove = vi.fn();
let adults: { family_id: string; user_id: string }[];
let createdBy: string;
let user: { id: string } | null;

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user } }) },
    from: (table: string) =>
      table === "families"
        ? chain({ data: { created_by: createdBy }, error: null })
        : chain({ data: adults, error: null }),
    rpc,
    storage: { from: () => ({ list: storageList, remove: storageRemove }) },
  }),
}));

import { leaveFamily } from "./actions";

beforeEach(() => {
  vi.clearAllMocks();
  user = { id: ME };
  createdBy = ME;
  adults = [
    { family_id: FAMILY, user_id: ME },
    { family_id: FAMILY, user_id: OTHER },
  ];
  rpc.mockResolvedValue({ error: null });
  storageList.mockResolvedValue({ data: [{ name: "mia.png" }] });
  storageRemove.mockResolvedValue({ data: [], error: null });
});

describe("leaveFamily: the confirmed case must still be the case", () => {
  it("refuses a stale 'handover' confirm when the other adult has left: nothing is deleted", async () => {
    adults = [{ family_id: FAMILY, user_id: ME }];
    const result = await leaveFamily("handover");
    expect(result).toEqual({ ok: false, error: MEMBER_ERRORS.leave_case_changed });
    expect(rpc).not.toHaveBeenCalled();
    expect(storageList).not.toHaveBeenCalled();
    expect(storageRemove).not.toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledWith(FAMILY_PATH);
    expect(redirect).not.toHaveBeenCalled();
  });

  it("refuses a stale 'last' confirm when another adult has joined: the family is not handed over", async () => {
    const result = await leaveFamily("last");
    expect(result).toEqual({ ok: false, error: MEMBER_ERRORS.leave_case_changed });
    expect(rpc).not.toHaveBeenCalled();
    expect(storageRemove).not.toHaveBeenCalled();
    expect(revalidatePath).toHaveBeenCalledWith(FAMILY_PATH);
  });

  it("refuses a stale 'member' confirm when the person has become the owner", async () => {
    const result = await leaveFamily("member");
    expect(result).toEqual({ ok: false, error: MEMBER_ERRORS.leave_case_changed });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("refuses a value that is not a leave case, and does nothing", async () => {
    const result = await leaveFamily("delete" as never);
    expect(result.ok).toBe(false);
    expect(rpc).not.toHaveBeenCalled();
    expect(storageRemove).not.toHaveBeenCalled();
  });

  it("refuses when nobody is signed in, or the caller is not an adult of a family", async () => {
    user = null;
    expect((await leaveFamily("member")).ok).toBe(false);
    user = { id: "00000000-0000-4000-8000-0000000000c3" };
    expect(await leaveFamily("member")).toEqual({ ok: false, error: MEMBER_ERRORS.not_family_adult });
    expect(rpc).not.toHaveBeenCalled();
  });
});

describe("leaveFamily: the confirmed case still holds", () => {
  it("handover: leaves through the RPC, removes no photos, and goes to onboarding", async () => {
    await expect(leaveFamily("handover")).rejects.toThrow(`NEXT_REDIRECT ${ONBOARDING_PATH}`);
    expect(rpc).toHaveBeenCalledWith("leave_family");
    expect(storageRemove).not.toHaveBeenCalled();
  });

  it("member: leaves through the RPC", async () => {
    createdBy = OTHER;
    await expect(leaveFamily("member")).rejects.toThrow(`NEXT_REDIRECT ${ONBOARDING_PATH}`);
    expect(rpc).toHaveBeenCalledWith("leave_family");
    expect(storageRemove).not.toHaveBeenCalled();
  });

  it("last: removes the family's photos first, then deletes the family through the RPC", async () => {
    adults = [{ family_id: FAMILY, user_id: ME }];
    await expect(leaveFamily("last")).rejects.toThrow(`NEXT_REDIRECT ${ONBOARDING_PATH}`);
    expect(storageRemove).toHaveBeenCalledWith([`${FAMILY}/mia.png`]);
    expect(storageRemove.mock.invocationCallOrder[0]).toBeLessThan(rpc.mock.invocationCallOrder[0]);
  });

  it("returns the mapped message when the RPC refuses", async () => {
    rpc.mockResolvedValue({ error: { code: "42501", message: "not_family_adult" } });
    expect(await leaveFamily("handover")).toEqual({ ok: false, error: MEMBER_ERRORS.not_family_adult });
  });
});
