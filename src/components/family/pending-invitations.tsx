import type { PendingInvitation } from "@/lib/family/queries";
import { INVITE_COPY } from "@/lib/copy";
import { PendingInvitationRow } from "./pending-invitation-row";

/** The family's pending invitations, each with Revoke. */
export function PendingInvitations({ invitations }: { invitations: PendingInvitation[] }) {
  return (
    <section className="flex flex-col gap-2" aria-labelledby="pending-invitations-heading">
      <h2 id="pending-invitations-heading" className="text-sm font-medium text-muted-foreground">
        {INVITE_COPY.pendingHeading}
      </h2>
      <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
        {invitations.map((invitation) => (
          <PendingInvitationRow key={invitation.id} invitation={invitation} />
        ))}
      </ul>
    </section>
  );
}
