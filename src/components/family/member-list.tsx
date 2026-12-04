import { AdultRow, type AdultRowMember } from "./adult-row";

export type MemberListItem = AdultRowMember;

/** The adults of a family, each as an AdultRow (photo or initials, owner label, actions). */
export function MemberList({ members, viewerIsOwner }: { members: MemberListItem[]; viewerIsOwner: boolean }) {
  return (
    <ul className="flex flex-col divide-y divide-border rounded-lg border border-border">
      {members.map((member) => (
        <AdultRow key={member.id} member={member} viewerIsOwner={viewerIsOwner} />
      ))}
    </ul>
  );
}
