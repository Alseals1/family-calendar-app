// The way back to an invite after registering. The confirmation email cannot carry a
// return path (its template and the auth redirect allow-list stay unchanged), so the
// register action leaves the validated invite path in this cookie, and /auth/confirm
// reads it (validated again) and clears it. httpOnly, and it only ever holds the user's
// own /invite/<token> path.

export const INVITE_NEXT_COOKIE = "fc_invite_next";

/** As long as an invitation lives (7 days). */
const MAX_AGE_SECONDS = 7 * 24 * 60 * 60;

export function inviteNextCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    maxAge: MAX_AGE_SECONDS,
    secure: process.env.NODE_ENV === "production",
  };
}
