import { beforeEach, describe, expect, it, vi } from "vitest";
import { SETTINGS_PATH } from "@/lib/auth/redirects";
import { DISPLAY_COPY } from "@/lib/copy";

// Creating and revoking wall display links (T34, #120). The token is a credential, so it goes
// back to the caller once and nowhere else.

const TOKEN = "Ab3_-".repeat(8) + "xyz";
const ID = "00000000-0000-4000-8000-0000000000d1";

const revalidatePath = vi.fn();
const rpc = vi.fn();
vi.mock("next/cache", () => ({ revalidatePath: (path: string) => revalidatePath(path) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ rpc }) }));

import { createDisplayLink, revokeDisplayLink } from "./actions";
import { DISPLAY_LINK_IDLE_STATE } from "./form-state";

function form(label: string): FormData {
  const data = new FormData();
  data.set("label", label);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("createDisplayLink", () => {
  it("creates the link with the trimmed label and returns its path once", async () => {
    rpc.mockResolvedValue({ data: TOKEN, error: null });
    const logs = (["log", "info", "warn", "error", "debug"] as const).map((level) =>
      vi.spyOn(console, level).mockImplementation(() => {}),
    );

    const state = await createDisplayLink(DISPLAY_LINK_IDLE_STATE, form("  Kitchen "));

    expect(rpc).toHaveBeenCalledWith("create_display_link", { p_label: "Kitchen" });
    expect(state).toEqual({ status: "created", path: `/display/${TOKEN}` });
    expect(revalidatePath).toHaveBeenCalledWith(SETTINGS_PATH);
    for (const log of logs) {
      expect(log).not.toHaveBeenCalled();
      log.mockRestore();
    }
  });

  it("refuses a bad label before it reaches the database", async () => {
    const state = await createDisplayLink(DISPLAY_LINK_IDLE_STATE, form("   "));
    expect(state).toEqual({ status: "error", fieldErrors: { label: DISPLAY_COPY.labelRequired }, label: "   " });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("shows the limit in app copy and keeps the label", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "P0001", message: "display_link_limit" } });
    const state = await createDisplayLink(DISPLAY_LINK_IDLE_STATE, form("Hall"));
    expect(state).toEqual({ status: "error", formError: DISPLAY_COPY.errors.display_link_limit, label: "Hall" });
    expect(revalidatePath).not.toHaveBeenCalled();
  });
});

describe("revokeDisplayLink", () => {
  it("revokes by id and refreshes Settings", async () => {
    rpc.mockResolvedValue({ data: null, error: null });
    expect(await revokeDisplayLink(ID)).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("revoke_display_link", { p_id: ID });
    expect(revalidatePath).toHaveBeenCalledWith(SETTINGS_PATH);
  });

  it("refuses an id that is not a uuid without a call", async () => {
    expect(await revokeDisplayLink("kitchen")).toEqual({ ok: false, error: DISPLAY_COPY.genericError });
    expect(rpc).not.toHaveBeenCalled();
  });

  it("maps a refusal to app copy", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "P0001", message: "display_link_not_found" } });
    expect(await revokeDisplayLink(ID)).toEqual({ ok: false, error: DISPLAY_COPY.errors.display_link_not_found });
  });
});
