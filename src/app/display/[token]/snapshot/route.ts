import { NextResponse } from "next/server";
import { z } from "zod";
import { toDisplayData } from "@/lib/display/snapshot";
import { isDisplayToken } from "@/lib/display/token";
import { createAnonClient } from "@/lib/supabase/anon";

export const dynamic = "force-dynamic";

const windowSchema = z.object({ from: z.iso.datetime(), to: z.iso.datetime() });

const WINDOW_INVALID = "display_window_invalid";

function answer(body: object, status: number): NextResponse {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

const unavailable = () => answer({ status: "unavailable" }, 404);
const invalid = () => answer({ status: "invalid" }, 400);

/**
 * The Family events of one wall display link (T34, D-35), for `?from&to`. No session is read: the
 * token in the path is the credential, so nothing here logs it or puts the URL in an error. A
 * revoked, unknown or malformed token gets the same answer.
 */
export async function GET(request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!isDisplayToken(token)) return unavailable();
  const parsed = windowSchema.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return invalid();
  const { from, to } = parsed.data;

  try {
    const { data, error } = await createAnonClient().rpc("display_snapshot", {
      p_token: token,
      p_from: from,
      p_to: to,
    });
    if (error) return error.message === WINDOW_INVALID ? invalid() : answer({ status: "error" }, 500);
    if (data === null) return unavailable();
    return answer({ status: "ok", data: toDisplayData(data, { start: new Date(from), end: new Date(to) }) }, 200);
  } catch {
    return answer({ status: "error" }, 500);
  }
}
