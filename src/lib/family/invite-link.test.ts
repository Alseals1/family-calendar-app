import { describe, expect, it } from "vitest";
import { afterRevoke, type ShownInviteLink } from "./invite-link";

const link: ShownInviteLink = { invitePath: "/invite/abc", email: "sam@example.test", toastId: "t1" };

describe("afterRevoke", () => {
  it("keeps no link as no link", () => {
    expect(afterRevoke(null, "sam@example.test")).toBeNull();
  });

  it("clears the link when its invitation was revoked", () => {
    expect(afterRevoke(link, "sam@example.test")).toBeNull();
  });

  it("ignores case and surrounding spaces when matching the email", () => {
    expect(afterRevoke(link, "  SAM@Example.test ")).toBeNull();
  });

  it("returns the same object for a different email", () => {
    expect(afterRevoke(link, "riley@example.test")).toBe(link);
  });
});
