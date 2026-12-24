import { createECDH, randomUUID } from "node:crypto";
import { sendDueReminders } from "@/lib/reminders/send";
import { anonClient, type TestUser } from "./fixtures";
import { holdLocalLock, runLocalSql } from "./local-sql";

// Shared by the reminder suites (T24): this run's own push addresses, and one real send with a fake
// push service. The stack is shared, so a send may claim other runs' devices too: only addresses
// from `address()` are returned, and assertions are about those alone.

const run = randomUUID();
export const address = (name: string) => `https://web.push.apple.com/${run}/${name}`;

const ecdh = createECDH("prime256v1");
ecdh.generateKeys();
const keys = {
  publicKey: ecdh.getPublicKey().toString("base64url"),
  privateKey: Buffer.concat([Buffer.alloc(32), ecdh.getPrivateKey()]).subarray(-32).toString("base64url"),
};

/** A run may wait for the suites of other checkouts. */
export const TURN_TIMEOUT_MS = 60_000;

/**
 * A claim takes every alert that is due, for every adult, and each alert is claimed once. So two
 * suites that send at the same time take each other's alerts: one runs at a time.
 */
export const takeTurn = () => holdLocalLock("reminder sender tests");

export function newTicket(): string {
  return runLocalSql("select private.new_reminder_ticket();").trim();
}

/** Runs one send with a new ticket and returns this run's addresses that were posted to. */
export async function send(status = 201): Promise<string[]> {
  const posted: string[] = [];
  await sendDueReminders({
    supabase: anonClient(),
    ticket: newTicket(),
    keys,
    subject: "http://localhost:3000",
    testOrigin: null,
    fetch: (async (url: string) => {
      const mine = url.startsWith(address(""));
      if (mine) posted.push(url);
      return new Response(null, { status: mine ? status : 201 });
    }) as unknown as typeof fetch,
  });
  return posted.sort();
}

export async function addEvent(
  user: TestUser,
  familyId: string,
  event: { title: string; visibility: "private" | "shared" | "family"; minutes: number },
): Promise<void> {
  const start = Date.now() + event.minutes * 60_000;
  const { error } = await user.client.from("events").insert({
    family_id: familyId,
    created_by: user.id,
    title: event.title,
    start_time: new Date(start).toISOString(),
    end_time: new Date(start + 3_600_000).toISOString(),
    visibility: event.visibility,
    calendar_type: event.visibility === "family" ? "family" : "personal",
  });
  if (error) throw error;
}

export async function chooseEach(user: TestUser): Promise<void> {
  const { error } = await user.client.from("reminder_settings").upsert({ user_id: user.id, mode: "each" });
  if (error) throw error;
}
