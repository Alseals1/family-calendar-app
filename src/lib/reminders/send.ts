import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { isAllowedPushEndpoint } from "./endpoint-policy";
import type { PushKeys } from "./push-keys";
import { vapidAuthorization } from "./vapid";

const GROUP = 20;
const TIMEOUT_MS = 5_000;
/** How long a push service keeps the wake-up for a phone that is offline: 4 hours. */
const TTL_SECONDS = 4 * 60 * 60;

type Outcome = "sent" | "gone" | "failed";

export type SendInput = {
  /** A client with no session (createAnonClient): the ticket is the credential. */
  supabase: SupabaseClient<Database>;
  ticket: string;
  keys: PushKeys;
  /** The site's address, which the push services see as the sender. */
  subject: string;
  testOrigin: string | null;
  fetch: typeof fetch;
};

/**
 * Trades the ticket for the addresses to wake and posts one empty push to each (D-37: the message
 * says nothing, and nothing here knows who or what it is for). The claim has already logged the
 * alerts, so a push that fails is dropped and never retried: a retry could alert twice (D-42).
 * Addresses the push service reports as gone are deleted. Logs counts only.
 */
export async function sendDueReminders(input: SendInput): Promise<Record<Outcome, number>> {
  const { supabase, ticket } = input;
  const counts: Record<Outcome, number> = { sent: 0, gone: 0, failed: 0 };
  const { data, error } = await supabase.rpc("claim_due_reminders", { p_ticket: ticket });
  if (error || !data?.length) return counts;

  const gone: string[] = [];
  for (let i = 0; i < data.length; i += GROUP) {
    const group = data.slice(i, i + GROUP);
    const outcomes = await Promise.all(group.map((endpoint) => push(endpoint, input)));
    outcomes.forEach((outcome, index) => {
      counts[outcome] += 1;
      if (outcome === "gone") gone.push(group[index]);
    });
  }
  if (gone.length > 0) await supabase.rpc("forget_push_devices", { p_ticket: ticket, p_endpoints: gone });

  console.info(`reminders: sent ${counts.sent}, gone ${counts.gone}, failed ${counts.failed}`);
  return counts;
}

async function push(endpoint: string, { keys, subject, testOrigin, fetch }: SendInput): Promise<Outcome> {
  if (!isAllowedPushEndpoint(endpoint, testOrigin)) return "gone";
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        Authorization: vapidAuthorization(endpoint, keys, subject, Date.now()),
        TTL: String(TTL_SECONDS),
        Urgency: "high",
        // One waiting wake-up is enough: the device loads everything it has missed.
        Topic: "reminders",
      },
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (response.ok) return "sent";
    return response.status === 404 || response.status === 410 ? "gone" : "failed";
  } catch {
    return "failed";
  }
}
