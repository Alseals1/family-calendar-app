import { describe, expect, it } from "vitest";
import { MEMBER_ERRORS } from "@/lib/copy";
import { memberErrorMessage } from "./member-outcome";

describe("memberErrorMessage", () => {
  it.each([
    ["42501", "not_family_owner"],
    ["42501", "not_family_adult"],
    ["P0001", "member_not_found"],
    ["P0001", "member_not_adult"],
    ["P0001", "cannot_remove_self"],
  ] as const)("maps %s %s to its own copy", (code, message) => {
    expect(memberErrorMessage({ code, message })).toBe(MEMBER_ERRORS[message]);
  });

  it("maps an unknown message to the generic failure", () => {
    expect(memberErrorMessage({ code: "P0001", message: "something else" })).toBe(MEMBER_ERRORS.generic);
  });

  it("does not trust a known message with an unexpected code, or with none", () => {
    expect(memberErrorMessage({ code: "23514", message: "not_family_owner" })).toBe(MEMBER_ERRORS.generic);
    expect(memberErrorMessage({ message: "member_not_found" })).toBe(MEMBER_ERRORS.generic);
    expect(memberErrorMessage({})).toBe(MEMBER_ERRORS.generic);
  });

  it("never returns Supabase's own text", () => {
    const raw = 'update or delete on table "families" violates foreign key constraint';
    expect(memberErrorMessage({ code: "23503", message: raw })).toBe(MEMBER_ERRORS.generic);
  });

  it("gives every error key a distinct, non-empty message", () => {
    const messages = Object.values(MEMBER_ERRORS);
    expect(messages.every((m) => m.length > 0)).toBe(true);
    expect(new Set(messages).size).toBe(messages.length);
  });
});
