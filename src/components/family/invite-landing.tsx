import Link from "next/link";
import { LOGIN_PATH, REGISTER_PATH } from "@/lib/auth/redirects";
import { INVITE_COPY } from "@/lib/copy";
import { buttonVariants } from "@/components/ui/button";
import { MASTHEAD_HEADING_CLASS } from "@/components/layout/masthead";

/** What a signed-out visitor sees on an invite link: register or log in, then come back. */
export function InviteLanding({ invitePath }: { invitePath: string }) {
  const next = `next=${encodeURIComponent(invitePath)}`;
  return (
    <div className="flex flex-col gap-4">
      <h1 className={MASTHEAD_HEADING_CLASS}>{INVITE_COPY.landingHeading}</h1>
      <p className="text-sm text-muted-foreground">{INVITE_COPY.landingBody}</p>
      <Link href={`${REGISTER_PATH}?${next}`} className={buttonVariants({ width: "full" })}>
        {INVITE_COPY.createAccount}
      </Link>
      <Link href={`${LOGIN_PATH}?${next}`} className={buttonVariants({ variant: "outline", width: "full" })}>
        {INVITE_COPY.logIn}
      </Link>
    </div>
  );
}
