import { execFileSync } from "node:child_process";
import { expect, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { FAMILY_COPY } from "../../src/lib/copy";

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

/** A client signed in as the adult with these credentials, and their family. */
export async function signedInClient({ email, password }: { email: string; password: string }) {
  const { url, anonKey } = supabaseEnv();
  const client = createClient(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false } });
  const signedIn = await client.auth.signInWithPassword({ email, password });
  if (signedIn.error) throw signedIn.error;
  const userId = signedIn.data.user.id;

  const mine = await client.from("family_members").select("family_id").eq("user_id", userId).single();
  if (mine.error) throw mine.error;
  return { client, userId, familyId: mine.data.family_id as string };
}

/** Adds a child to the family of the adult with these credentials. Returns the child's member id. */
export async function addChild(
  credentials: { email: string; password: string },
  { name, color }: { name: string; color: string },
): Promise<string> {
  const { client, familyId } = await signedInClient(credentials);
  const child = await client
    .from("family_members")
    .insert({ family_id: familyId, member_type: "child", member_name: name, calendar_color: color })
    .select("id")
    .single();
  if (child.error) throw child.error;
  return child.data.id;
}

/** On /family, adds a child through the form and waits until the child is listed. */
export async function addChildOnFamilyScreen(page: Page, name: string, colorName: string) {
  await page.getByRole("button", { name: FAMILY_COPY.addChild }).click();
  await page.getByLabel(FAMILY_COPY.childNameLabel).fill(name);
  await page.getByRole("radio", { name: colorName }).check({ force: true });
  await page.getByRole("button", { name: FAMILY_COPY.addChildSubmit }).click();
  // .last(): the toast of the previous child may still be on screen when a test adds several.
  await expect(page.getByText(FAMILY_COPY.childAddedToast).last()).toBeVisible();
  await expect(page.getByRole("listitem", { name, exact: true })).toBeVisible();
}
