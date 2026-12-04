import { execFileSync } from "node:child_process";
import { createClient } from "@supabase/supabase-js";

// There is no children screen until T09, so a test adds a child the way the app would: as the
// signed-in adult, through the public API and row level security. The anon key only, never
// the service-role key, and only ever against a local Supabase.

const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost"]);

function supabaseEnv(): { url: string; anonKey: string } {
  let url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  let anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    const output = execFileSync("supabase", ["status", "-o", "env"], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    const values: Record<string, string> = {};
    for (const line of output.split("\n")) {
      const match = /^([A-Z_]+)="(.*)"$/.exec(line.trim());
      if (match) values[match[1]] = match[2];
    }
    url = values.API_URL;
    anonKey = values.ANON_KEY;
  }
  if (!url || !anonKey) throw new Error("Local Supabase is not running. Start it with: npx supabase start");
  if (!LOCAL_HOSTS.has(new URL(url).hostname)) {
    throw new Error(`Refusing to add a test child on a non-local Supabase: ${new URL(url).hostname}`);
  }
  return { url, anonKey };
}

/** Adds a child to the family of the adult with these credentials. Returns the child's member id. */
export async function addChild(
  { email, password }: { email: string; password: string },
  { name, color }: { name: string; color: string },
): Promise<string> {
  const { url, anonKey } = supabaseEnv();
  const client = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const signedIn = await client.auth.signInWithPassword({ email, password });
  if (signedIn.error) throw signedIn.error;
  const userId = signedIn.data.user.id;

  const mine = await client.from("family_members").select("family_id").eq("user_id", userId).single();
  if (mine.error) throw mine.error;

  const child = await client
    .from("family_members")
    .insert({ family_id: mine.data.family_id, member_type: "child", member_name: name, calendar_color: color })
    .select("id")
    .single();
  if (child.error) throw child.error;
  return child.data.id;
}
