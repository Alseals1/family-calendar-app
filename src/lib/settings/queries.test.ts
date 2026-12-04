import type { SupabaseClient } from "@supabase/supabase-js";
import { describe, expect, it, vi } from "vitest";
import type { Database } from "@/types/database";
import { getMyPreferences } from "./queries";

function client(result: { data: unknown; error: unknown }) {
  const rpc = vi.fn(async () => result);
  return { supabase: { rpc } as unknown as SupabaseClient<Database>, rpc };
}

describe("getMyPreferences", () => {
  it("reads through the get_my_preferences RPC and maps the first row", async () => {
    const { supabase, rpc } = client({ data: [{ week_starts_on: 1, default_view: "agenda" }], error: null });
    expect(await getMyPreferences(supabase)).toEqual({ weekStartsOn: 1, defaultView: "agenda" });
    expect(rpc).toHaveBeenCalledWith("get_my_preferences");
  });

  it("returns the defaults for an error, an empty result and unknown values", async () => {
    const defaults = { weekStartsOn: 0, defaultView: "month" };
    expect(await getMyPreferences(client({ data: null, error: { message: "x" } }).supabase)).toEqual(defaults);
    expect(await getMyPreferences(client({ data: [], error: null }).supabase)).toEqual(defaults);
    expect(
      await getMyPreferences(client({ data: [{ week_starts_on: 7, default_view: "day" }], error: null }).supabase),
    ).toEqual(defaults);
  });
});
