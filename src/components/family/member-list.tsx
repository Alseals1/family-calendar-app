import { AdultRow, type AdultRowMember } from "./adult-row";
import { RULED_LIST_CLASS } from "@/components/layout/section";

export type MemberListItem = AdultRowMember;

/** The adults of a family, each as an AdultRow (photo or initials, owner label, actions). */
export function MemberList({ members, viewerIsOwner }: { members: MemberListItem[]; viewerIsOwner: boolean }) {
  return (
    <ul className={RULED_LIST_CLASS}>
      {members.map((member) => (
        <AdultRow key={member.id} member={member} viewerIsOwner={viewerIsOwner} />
      ))}
    </ul>
  );
}
