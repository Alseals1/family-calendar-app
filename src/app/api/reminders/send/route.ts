import { pushTestOriginFromEnv } from "@/lib/reminders/endpoint-policy";
import { pushKeysFromEnv } from "@/lib/reminders/push-keys";
import { reminderTicketSchema } from "@/lib/reminders/schemas";
import { sendDueReminders } from "@/lib/reminders/send";
import { createAnonClient } from "@/lib/supabase/anon";

export const dynamic = "force-dynamic";

// Never a body: pg_net keeps the response in the database for hours.
function empty(status: 204 | 400 | 503): Response {
  return new Response(null, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * Called by Postgres (private.reminder_tick) with a one-time ticket, when a reminder is due. There
 * is no session and no Origin header, so the ticket is the only credential. The keys are checked
 * before the ticket is used: without them nothing is claimed, so nothing is marked as sent.
 */
export async function POST(request: Request): Promise<Response> {
  const keys = pushKeysFromEnv();
  const subject = process.env.NEXT_PUBLIC_SITE_URL;
  if (!keys || !subject) return empty(503);

  const body: unknown = await request.json().catch(() => null);
  const parsed = reminderTicketSchema.safeParse(body);
  if (!parsed.success) return empty(400);

  await sendDueReminders({
    supabase: createAnonClient(),
    ticket: parsed.data.ticket,
    keys,
    subject,
    testOrigin: pushTestOriginFromEnv(),
    fetch,
  });
  return empty(204);
}
