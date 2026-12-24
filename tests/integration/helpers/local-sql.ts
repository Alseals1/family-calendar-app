import { execFileSync, spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

// Runs SQL as the database superuser inside the LOCAL Supabase container.
//
// Why this exists: until the RPCs land (create_family in T07,
// accept_invitation in T08), families and adult family_members cannot be
// created through the API, and CLAUDE.md forbids the service-role key. So the
// integration tests build those fixtures, and clean up afterwards, through
// `docker exec ... psql` on the local stack. Use it for fixtures and cleanup
// only, never for assertions: every assertion goes through supabase-js with a
// real user's JWT.

// Vitest and Playwright both run from the repo root (Playwright cannot load import.meta here).
const CONFIG_PATH = resolve(process.cwd(), "supabase/config.toml");
const LOCAL_HOSTS = new Set(["127.0.0.1", "localhost"]);

function projectId(): string {
  const config = readFileSync(CONFIG_PATH, "utf8");
  const match = /^project_id\s*=\s*"([^"]+)"/m.exec(config);
  if (!match) throw new Error(`No project_id in ${CONFIG_PATH}`);
  return match[1];
}

function assertLocalStack(): void {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!url) throw new Error("NEXT_PUBLIC_SUPABASE_URL is not set");
  const { hostname } = new URL(url);
  if (!LOCAL_HOSTS.has(hostname)) {
    throw new Error(`runLocalSql refuses to run: ${hostname} is not a local Supabase stack`);
  }
}

/** Runs `sql` with psql in the local DB container and returns its unaligned output. */
export function runLocalSql(sql: string): string {
  assertLocalStack();
  return execFileSync(
    "docker",
    [
      "exec",
      "-i",
      `supabase_db_${projectId()}`,
      "psql",
      "-U",
      "postgres",
      "-d",
      "postgres",
      "-v",
      "ON_ERROR_STOP=1",
      "-At",
    ],
    { input: sql, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] },
  );
}

/**
 * Waits for a named lock on the local stack, then holds it until the returned function is called.
 * For suites that would take each other's data: it works across test files and across checkouts that
 * share the stack. psql holds the lock while its input is open, so it is freed even if a run dies.
 */
export async function holdLocalLock(name: string): Promise<() => void> {
  assertLocalStack();
  const psql = spawn(
    "docker",
    ["exec", "-i", `supabase_db_${projectId()}`, "psql", "-U", "postgres", "-d", "postgres", "-v", "ON_ERROR_STOP=1", "-v", `name=${name}`, "-At"],
    { stdio: ["pipe", "pipe", "inherit"] },
  );
  psql.stdin.write("select pg_advisory_lock(hashtextextended(:'name', 0));\n\\echo held\n");
  await new Promise<void>((resolveHeld, reject) => {
    let output = "";
    psql.stdout.on("data", (chunk: Buffer) => {
      output += chunk.toString();
      if (output.includes("held")) resolveHeld();
    });
    psql.once("error", reject);
    psql.once("exit", () => reject(new Error(`psql ended before it held the lock "${name}"`)));
  });
  return () => {
    psql.stdin.end();
  };
}
