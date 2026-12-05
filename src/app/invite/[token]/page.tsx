import Link from "next/link";
import { CalendarDays } from "lucide-react";
import { AcceptInvitationForm } from "@/components/family/accept-invitation-form";
import { InviteLanding } from "@/components/family/invite-landing";
import { Button } from "@/components/ui/button";
import { logOut } from "@/lib/auth/actions";
import { hasFamily } from "@/lib/auth/family";
import { CALENDAR_PATH, invitePath } from "@/lib/auth/redirects";
import { APP_NAME, INVITE_COPY } from "@/lib/copy";
import { invitationTokenSchema } from "@/lib/family/schemas";
import { createClient } from "@/lib/supabase/server";
import { MASTHEAD_HEADING_CLASS } from "@/components/layout/masthead";

export const dynamic = "force-dynamic";

/**
 * The page an invitation link opens. Public (the proxy lets /invite/ through). Nothing about
 * the invitation is read here: the token is only checked for shape, and accept_invitation
 * decides everything else, so a signed-out visitor learns nothing from the link.
 */
export default async function InvitePage({ params }: PageProps<"/invite/[token]">) {
  const { token } = await params;
  const valid = invitationTokenSchema.safeParse(token).success;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center gap-6 p-6">
      <div className="flex items-center justify-center gap-2 text-foreground">
        <CalendarDays aria-hidden="true" className="size-6" />
        <span className="font-display text-lg font-semibold">{APP_NAME}</span>
      </div>
      {valid ? <InviteBody token={token} /> : <p role="alert">{INVITE_COPY.invalidLink}</p>}
    </main>
  );
}

async function InviteBody({ token }: { token: string }) {
  const path = invitePath(token);
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return <InviteLanding invitePath={path} />;

  if (await hasFamily(supabase, user.id)) {
    return (
      <div className="flex flex-col gap-4">
        <h1 className={MASTHEAD_HEADING_CLASS}>{INVITE_COPY.alreadyInFamilyHeading}</h1>
        <p className="text-sm text-muted-foreground">{INVITE_COPY.alreadyInFamilyBody}</p>
        <Link href={CALENDAR_PATH} className="text-sm font-medium text-foreground underline underline-offset-4">
          {INVITE_COPY.goToCalendar}
        </Link>
      </div>
    );
  }

  // Prefill the name from the profile (RLS lets a user read their own row).
  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", user.id)
    .maybeSingle();

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h1 className={MASTHEAD_HEADING_CLASS}>{INVITE_COPY.acceptHeading}</h1>
        <p className="text-sm text-muted-foreground">{INVITE_COPY.acceptIntro}</p>
        <p className="text-sm text-muted-foreground">
          {INVITE_COPY.signedInAs} <strong className="text-foreground">{user.email}</strong>
        </p>
      </div>
      <AcceptInvitationForm token={token} defaultDisplayName={profile?.full_name ?? ""} />
      <form action={logOut}>
        <input type="hidden" name="next" value={path} />
        <Button type="submit" variant="outline" width="full">
          {INVITE_COPY.useDifferentAccount}
        </Button>
      </form>
    </div>
  );
}
