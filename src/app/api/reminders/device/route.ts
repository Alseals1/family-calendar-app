import { NextResponse } from "next/server";
import { isSameOrigin } from "@/lib/auth/same-origin";
import { pushTestOriginFromEnv } from "@/lib/reminders/endpoint-policy";
import { deviceSchema } from "@/lib/reminders/schemas";
import { createClient } from "@/lib/supabase/server";

function answer(on: boolean, status = 200): Response {
  return NextResponse.json({ on }, { status, headers: { "Cache-Control": "no-store" } });
}

/**
 * The app opened on a device that has reminders on (ReminderSync). Moves the device to the current
 * sign-in for the same adult, and answers whether it is on. Never registers a new device.
 */
export async function POST(request: Request): Promise<Response> {
  if (!isSameOrigin(request.headers)) return answer(false, 403);
  const parsed = deviceSchema(pushTestOriginFromEnv()).safeParse(await request.json().catch(() => null));
  if (!parsed.success) return answer(false, 400);
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("refresh_push_device", {
    p_endpoint: parsed.data.endpoint,
    p_time_zone: parsed.data.timeZone,
  });
  return answer(!error && data === true);
}
