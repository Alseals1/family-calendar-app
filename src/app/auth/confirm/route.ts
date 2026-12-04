import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { hasFamily } from "@/lib/auth/family";
import { INVITE_NEXT_COOKIE } from "@/lib/auth/invite-return";
import { confirmFailurePath, confirmSuccessPath } from "@/lib/auth/redirects";
import { confirmParamsSchema } from "@/lib/auth/schemas";
import { createClient } from "@/lib/supabase/server";

/**
 * Target of the emailed links: sign-up confirmation and password reset. The email templates
 * build the URL (supabase/templates). A good link starts a session; a reset link then goes
 * to /reset-password, any other back to the invite the user registered from (the
 * fc_invite_next cookie, validated again in confirmSuccessPath) or to their landing page.
 */
export async function GET(request: NextRequest) {
  const fail = () =>
    NextResponse.redirect(
      new URL(confirmFailurePath(request.nextUrl.searchParams.get("type")), request.url),
    );

  const params = confirmParamsSchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!params.success) return fail();

  const supabase = await createClient();
  const { data, error } = await supabase.auth.verifyOtp(params.data);
  if (error || !data.user) return fail();

  // A reset link goes straight to the reset form, so the family lookup is not needed.
  const isRecovery = params.data.type === "recovery";
  const cookieStore = await cookies();
  const path = confirmSuccessPath({
    type: params.data.type,
    hasFamily: isRecovery ? false : await hasFamily(supabase, data.user.id),
    next: cookieStore.get(INVITE_NEXT_COOKIE)?.value,
  });
  if (!isRecovery) cookieStore.delete(INVITE_NEXT_COOKIE);
  return NextResponse.redirect(new URL(path, request.url));
}
