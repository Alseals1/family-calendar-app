import { afterEach, describe, expect, it, vi } from "vitest";
import { INVITE_NEXT_COOKIE, inviteNextCookieOptions } from "./invite-return";

afterEach(() => vi.unstubAllEnvs());

describe("invite return cookie", () => {
  it("has a fixed name", () => {
    expect(INVITE_NEXT_COOKIE).toBe("fc_invite_next");
  });

  it("is httpOnly, SameSite=Lax, site-wide and lasts as long as an invitation (7 days)", () => {
    expect(inviteNextCookieOptions()).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 7 * 24 * 60 * 60,
    });
  });

  it("is secure in production only", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(inviteNextCookieOptions().secure).toBe(true);
    vi.stubEnv("NODE_ENV", "development");
    expect(inviteNextCookieOptions().secure).toBe(false);
  });
});
