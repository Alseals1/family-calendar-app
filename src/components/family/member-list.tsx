import { FAMILY_COPY } from "@/lib/copy";
import { MemberAvatar } from "./member-avatar";

export type MemberListItem = {
  id: string;
  name: string;
  color: string;
  isOwner: boolean;
  avatarUrl: string | null;
};

/** The adults of a family: photo or initials on their color, name, and an "Owner" label. */
export function MemberList({ members }: { members: MemberListItem[] }) {
  return (
    <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
      {members.map((member) => (
        <li key={member.id} className="flex min-h-11 items-center gap-3 px-4 py-2">
          <MemberAvatar name={member.name} color={member.color} avatarUrl={member.avatarUrl} />
          <span className="flex-1">{member.name}</span>
          {member.isOwner ? (
            <span className="text-sm text-muted-foreground">{FAMILY_COPY.ownerLabel}</span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}
