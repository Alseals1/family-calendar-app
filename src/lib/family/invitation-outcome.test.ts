import { describe, expect, it } from "vitest";
import { INVITE_COPY } from "@/lib/copy";
import { invitationErrorMessage } from "./invitation-outcome";

describe("invitationErrorMessage", () => {
  it.each([
    ["P0001", "invitation_not_found"],
    ["P0001", "invitation_wrong_email"],
    ["P0001", "invitation_used"],
    ["P0001", "invitation_revoked"],
    ["P0001", "invitation_expired"],
    ["P0001", "already_in_family"],
    ["P0001", "family_full"],
    ["P0001", "already_member"],
    ["22023", "invalid_email"],
    ["42501", "not_family_adult"],
  ] as const)("maps %s %s to its own copy", (code, message) => {
    expect(invitationErrorMessage({ code, message })).toBe(INVITE_COPY.errors[message]);
  });

  it("maps an unknown message to the generic failure", () => {
    expect(invitationErrorMessage({ code: "P0001", message: "something else" })).toBe(INVITE_COPY.genericError);
  });

  it("does not trust a known message with an unexpected code", () => {
    expect(invitationErrorMessage({ code: "23514", message: "family_full" })).toBe(INVITE_COPY.genericError);
    expect(invitationErrorMessage({ message: "family_full" })).toBe(INVITE_COPY.genericError);
  });

  it("never returns Supabase's own text", () => {
    const raw = 'duplicate key value violates unique constraint "x"';
    expect(invitationErrorMessage({ code: "23505", message: raw })).toBe(INVITE_COPY.genericError);
  });

  it("gives every error key a distinct, non-empty message", () => {
    const messages = Object.values(INVITE_COPY.errors);
    expect(messages.every((m) => m.length > 0)).toBe(true);
    expect(new Set(messages).size).toBe(messages.length);
  });
});
