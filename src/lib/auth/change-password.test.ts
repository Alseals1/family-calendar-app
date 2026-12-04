import { beforeEach, describe, expect, it, vi } from "vitest";
import { AUTH_COPY } from "@/lib/copy";

// changePassword (T17): re-checks the current password, then updates it, then signs out the
// user's other sessions. A password is never returned or logged.

vi.mock("next/headers", () => ({ cookies: async () => ({ set: vi.fn() }) }));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));

const getUser = vi.fn();
const signInWithPassword = vi.fn();
const updateUser = vi.fn();
const signOut = vi.fn();
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getUser, signInWithPassword, updateUser, signOut } }),
}));

import { changePassword } from "./actions";

function form(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) data.set(key, value);
  return data;
}
const IDLE = { status: "idle" } as const;
const valid = { currentPassword: "old-password-1", password: "new-password-2" };

beforeEach(() => {
  vi.clearAllMocks();
  getUser.mockResolvedValue({ data: { user: { id: "u1", email: "pat@example.test" } } });
  signInWithPassword.mockResolvedValue({ data: { user: { id: "u1" } }, error: null });
  updateUser.mockResolvedValue({ error: null });
  signOut.mockResolvedValue({ error: null });
});

describe("changePassword", () => {
  it("checks the current password, updates, then signs out the other sessions, in that order", async () => {
    const order: string[] = [];
    signInWithPassword.mockImplementation(async () => (order.push("check"), { data: {}, error: null }));
    updateUser.mockImplementation(async () => (order.push("update"), { error: null }));
    signOut.mockImplementation(async () => (order.push("signOut"), { error: null }));

    expect(await changePassword(IDLE, form(valid))).toEqual({ status: "changed" });
    expect(order).toEqual(["check", "update", "signOut"]);
    expect(signInWithPassword).toHaveBeenCalledWith({ email: "pat@example.test", password: valid.currentPassword });
    expect(updateUser).toHaveBeenCalledWith({ password: valid.password });
    expect(signOut).toHaveBeenCalledWith({ scope: "others" });
  });

  it("refuses invalid input on the server too", async () => {
    const short = await changePassword(IDLE, form({ currentPassword: "x", password: "short" }));
    expect(short).toMatchObject({ status: "error", fieldErrors: { password: AUTH_COPY.passwordTooShort } });
    const blank = await changePassword(IDLE, form({ currentPassword: "", password: valid.password }));
    expect(blank).toMatchObject({ status: "error", fieldErrors: { currentPassword: AUTH_COPY.currentPasswordRequired } });
    expect(signInWithPassword).not.toHaveBeenCalled();
    expect(updateUser).not.toHaveBeenCalled();
  });

  it("puts a wrong current password on that field and changes nothing", async () => {
    signInWithPassword.mockResolvedValue({ data: { user: null }, error: { code: "invalid_credentials" } });
    const result = await changePassword(IDLE, form(valid));
    expect(result).toEqual({ status: "error", fieldErrors: { currentPassword: AUTH_COPY.currentPasswordWrong } });
    expect(updateUser).not.toHaveBeenCalled();
    expect(signOut).not.toHaveBeenCalled();
  });

  it("maps same_password to its copy on the new password field", async () => {
    updateUser.mockResolvedValue({ error: { code: "same_password" } });
    const result = await changePassword(IDLE, form(valid));
    expect(result).toEqual({ status: "error", fieldErrors: { password: AUTH_COPY.samePassword } });
    expect(signOut).not.toHaveBeenCalled();
  });

  it("returns a form error when there is no signed-in user or email", async () => {
    getUser.mockResolvedValue({ data: { user: null } });
    expect(await changePassword(IDLE, form(valid))).toMatchObject({ status: "error", formError: expect.any(String) });
    expect(signInWithPassword).not.toHaveBeenCalled();
  });

  it("never echoes a password in its result", async () => {
    updateUser.mockResolvedValue({ error: { code: "weak_password" } });
    const result = await changePassword(IDLE, form(valid));
    expect(JSON.stringify(result)).not.toContain(valid.password);
    expect(JSON.stringify(result)).not.toContain(valid.currentPassword);
  });
});
