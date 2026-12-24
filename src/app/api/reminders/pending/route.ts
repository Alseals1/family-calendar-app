import { NextResponse } from "next/server";
import { isSameOrigin } from "@/lib/auth/same-origin";
import { getPendingReminders } from "@/lib/reminders/pending";
import { pendingRequestSchema } from "@/lib/reminders/schemas";
import { createClient } from "@/lib/supabase/server";

const NO_STORE = { headers: { "Cache-Control": "no-store" } };

/**
 * The service worker asks for its text after an empty push (D-37), with the adult's own session.
 * Signed out, the proxy redirects and the worker shows the plain line instead. The request is
 * checked first, because taking an alert uses it up.
 */
export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request.headers)) return NextResponse.json({ notifications: [] }, { ...NO_STORE, status: 403 });
  const parsed = pendingRequestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ notifications: [] }, { ...NO_STORE, status: 400 });
  try {
    const notifications = await getPendingReminders(await createClient(), parsed.data.timeZone, new Date());
    return NextResponse.json({ notifications }, NO_STORE);
  } catch {
    return NextResponse.json({ notifications: [] }, { ...NO_STORE, status: 500 });
  }
}
