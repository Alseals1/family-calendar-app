import { NextResponse } from "next/server";
import { isSameOrigin } from "@/lib/auth/same-origin";
import { refreshStaleFeeds } from "@/lib/feeds/mutations";
import { timeZoneOrUtc } from "@/lib/feeds/schemas";
import { createClient } from "@/lib/supabase/server";

/**
 * The automatic refresh after Home or Calendar loads (D-31), as the signed-in viewer. A route and
 * not a server action: Next sends a page's actions one at a time, so a slow feed would hold up the
 * user's next save. Actions check the origin themselves; a route has to do it here.
 */
export async function POST(request: Request) {
  if (!isSameOrigin(request.headers)) return NextResponse.json({ changed: false }, { status: 403 });
  const body: unknown = await request.json().catch(() => null);
  const timeZone = timeZoneOrUtc((body as { timeZone?: unknown } | null)?.timeZone);
  const { changed } = await refreshStaleFeeds(await createClient(), timeZone);
  return NextResponse.json({ changed: changed > 0 });
}
