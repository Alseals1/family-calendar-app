import { redirect } from "next/navigation";
import { PageHeader } from "@/components/layout/page-header";
import { InviteForm } from "@/components/family/invite-form";
import { InviteLinkProvider } from "@/components/family/invite-link-context";
import { ChildrenSection } from "@/components/family/children-section";
import { LeaveFamily } from "@/components/family/leave-family";
import { MemberList } from "@/components/family/member-list";
import { PendingInvitations } from "@/components/family/pending-invitations";
import { LOGIN_PATH, ONBOARDING_PATH } from "@/lib/auth/redirects";
import { FAMILY_COPY, INVITE_COPY } from "@/lib/copy";
import { MAX_ADULTS } from "@/lib/family/limits";
import { getMyFamily, getPendingInvitations } from "@/lib/family/queries";
import { createClient } from "@/lib/supabase/server";
import { SECTION_HEADING_CLASS } from "@/components/layout/section";

export const dynamic = "force-dynamic";

// Adults, children, invitations and leaving (T08, T09).
export default async function FamilyPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect(LOGIN_PATH);

  const family = await getMyFamily(supabase, user.id);
  if (!family) redirect(ONBOARDING_PATH);
  const invitations = await getPendingInvitations(supabase, family.id);
  const hasRoom = family.members.length < MAX_ADULTS;

  return (
    <div className="flex flex-col gap-8 md:gap-10">
      <PageHeader title={FAMILY_COPY.familyHeading} description={family.name} />
      <section className="flex flex-col gap-3" aria-labelledby="adults-heading">
        <h2 id="adults-heading" className={SECTION_HEADING_CLASS}>
          {FAMILY_COPY.adultsHeading}
        </h2>
        <MemberList members={family.members} viewerIsOwner={family.viewerIsOwner} />
      </section>
      <ChildrenSection familyId={family.id} childProfiles={family.children} />
      <InviteLinkProvider>
        <section className="flex flex-col gap-3" aria-labelledby="invite-heading">
          <h2 id="invite-heading" className={SECTION_HEADING_CLASS}>
            {INVITE_COPY.inviteHeading}
          </h2>
          {hasRoom ? (
            <>
              <p className="text-sm text-muted-foreground">{INVITE_COPY.inviteIntro}</p>
              <InviteForm />
            </>
          ) : (
            <p className="text-sm text-muted-foreground">{INVITE_COPY.familyFull}</p>
          )}
        </section>
        {invitations.length > 0 ? <PendingInvitations invitations={invitations} /> : null}
      </InviteLinkProvider>
      <LeaveFamily
        viewerIsOwner={family.viewerIsOwner}
        adultCount={family.members.length}
        otherAdultName={family.members.find((member) => !member.isMe)?.name}
      />
    </div>
  );
}
