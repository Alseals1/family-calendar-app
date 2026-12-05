import type { PendingInvitation } from "@/lib/family/queries";
import { INVITE_COPY } from "@/lib/copy";
import { PendingInvitationRow } from "./pending-invitation-row";
import { RULED_LIST_CLASS, SECTION_HEADING_CLASS } from "@/components/layout/section";

/** The family's pending invitations, each with Revoke. */
export function PendingInvitations({ invitations }: { invitations: PendingInvitation[] }) {
  return (
    <section className="flex flex-col gap-3" aria-labelledby="pending-invitations-heading">
      <h2 id="pending-invitations-heading" className={SECTION_HEADING_CLASS}>
        {INVITE_COPY.pendingHeading}
      </h2>
      <ul className={RULED_LIST_CLASS}>
        {invitations.map((invitation) => (
          <PendingInvitationRow key={invitation.id} invitation={invitation} />
        ))}
      </ul>
    </section>
  );
}
