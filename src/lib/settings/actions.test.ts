import { beforeEach, describe, expect, it, vi } from "vitest";
import { CALENDAR_PATH, SETTINGS_PATH } from "@/lib/auth/redirects";
import { VIEW_COOKIE } from "@/lib/calendar/view";
import { SETTINGS_COPY } from "@/lib/copy";

// updatePreferences (T17, D-16): saves to the caller's own profiles row and, only when the default
// view changed, sets T14's last-view cookie to the new view.

const revalidatePath = vi.fn();
const cookieSet = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (path: string) => revalidatePath(path) }));
vi.mock("next/headers", () => ({ cookies: async () => ({ set: cookieSet }) }));

const ME = "00000000-0000-4000-8000-0000000000a1";
const update = vi.fn();
const eq = vi.fn();
let user: { id: string } | null;
let stored: { week_starts_on: number; default_view: string }[] | null;
let rows: { id: string }[];
let updateError: unknown;

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    auth: { getUser: async () => ({ data: { user } }) },
    rpc: async () => ({ data: stored, error: null }),
    from: () => ({
      update: (values: unknown) => {
        update(values);
        return {
          eq: (...args: unknown[]) => {
            eq(...args);
            return { select: async () => ({ data: rows, error: updateError }) };
          },
        };
      },
    }),
  }),
}));

import { updatePreferences } from "./actions";

beforeEach(() => {
  vi.clearAllMocks();
  user = { id: ME };
  stored = [{ week_starts_on: 0, default_view: "month" }];
  rows = [{ id: ME }];
  updateError = null;
});

describe("updatePreferences", () => {
  it("updates only the caller's own row with the parsed values", async () => {
    const result = await updatePreferences({ weekStartsOn: "1", defaultView: "month" });
    expect(result).toEqual({ ok: true });
    expect(update).toHaveBeenCalledWith({ week_starts_on: 1, default_view: "month" });
    expect(eq).toHaveBeenCalledWith("id", ME);
    expect(revalidatePath).toHaveBeenCalledWith(SETTINGS_PATH);
    expect(revalidatePath).toHaveBeenCalledWith(CALENDAR_PATH);
  });

  it("sets the last-view cookie when the default view changed", async () => {
    await updatePreferences({ weekStartsOn: "0", defaultView: "agenda" });
    expect(cookieSet).toHaveBeenCalledTimes(1);
    expect(cookieSet).toHaveBeenCalledWith(
      VIEW_COOKIE,
      "agenda",
      expect.objectContaining({ path: CALENDAR_PATH, sameSite: "lax", maxAge: 31_536_000 }),
    );
  });

  it("leaves the cookie alone when the default view is the same", async () => {
    stored = [{ week_starts_on: 0, default_view: "week" }];
    await updatePreferences({ weekStartsOn: "1", defaultView: "week" });
    expect(cookieSet).not.toHaveBeenCalled();
  });

  it("refuses invalid input without touching the database or the cookie", async () => {
    const result = await updatePreferences({ weekStartsOn: "2", defaultView: "day" });
    expect(result.ok).toBe(false);
    expect(update).not.toHaveBeenCalled();
    expect(cookieSet).not.toHaveBeenCalled();
  });

  it("fails when signed out", async () => {
    user = null;
    const result = await updatePreferences({ weekStartsOn: "0", defaultView: "month" });
    expect(result).toEqual({ ok: false, formError: SETTINGS_COPY.preferencesSaveFailed });
    expect(update).not.toHaveBeenCalled();
  });

  it("fails, with no cookie, when no row was updated", async () => {
    rows = [];
    const result = await updatePreferences({ weekStartsOn: "0", defaultView: "agenda" });
    expect(result).toEqual({ ok: false, formError: SETTINGS_COPY.preferencesSaveFailed });
    expect(cookieSet).not.toHaveBeenCalled();
  });

  it("fails, with no cookie, when the update errors", async () => {
    updateError = { code: "42501" };
    const result = await updatePreferences({ weekStartsOn: "0", defaultView: "agenda" });
    expect(result).toEqual({ ok: false, formError: SETTINGS_COPY.preferencesSaveFailed });
    expect(cookieSet).not.toHaveBeenCalled();
  });
});
