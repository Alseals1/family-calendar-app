import { MemberAvatar } from "@/components/family/member-avatar";
import { HOME_COPY } from "@/lib/copy";
import type { ChildView, MemberView } from "@/lib/family/queries";
import { SECTION_HEADING_CLASS } from "@/components/layout/section";

type MembersRowProps = { adults: MemberView[]; kids: ChildView[] };

/** The family at a glance (UI-2): every adult, then every child, as avatar and written name. */
export function MembersRow({ adults, kids }: MembersRowProps) {
  const people = [...adults, ...kids];
  return (
    <section aria-labelledby="home-members-heading" className="flex flex-col gap-2">
      <h2 id="home-members-heading" className={SECTION_HEADING_CLASS}>
        {HOME_COPY.membersHeading}
      </h2>
      {/* Scrolls sideways inside itself on a phone; the page never does. */}
      <ul className="flex gap-4 overflow-x-auto pb-1">
        {people.map((person) => (
          <li key={person.id} className="flex shrink-0 items-center gap-2">
            <MemberAvatar name={person.name} color={person.color} avatarUrl={person.avatarUrl} />
            <span className="max-w-32 truncate text-sm">{person.name}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}
