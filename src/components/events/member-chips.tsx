import { MemberToggleChip } from "@/components/members/member-toggle-chip";
import { EVENT_COPY } from "@/lib/copy";
import type { AssignableMember } from "@/lib/events/members";

type MemberChipsProps = {
  members: AssignableMember[];
  value: string[];
  onChange: (ids: string[]) => void;
};

/** Who an event is for: one toggle chip per member. */
export function MemberChips({ members, value, onChange }: MemberChipsProps) {
  if (members.length === 0) return null;
  const chosen = new Set(value);
  const toggle = (id: string) => onChange(chosen.has(id) ? value.filter((v) => v !== id) : [...value, id]);
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">{EVENT_COPY.membersLabel}</legend>
      <div className="flex flex-wrap gap-2">
        {members.map((member) => (
          <MemberToggleChip key={member.id} member={member} selected={chosen.has(member.id)} onToggle={() => toggle(member.id)} />
        ))}
      </div>
    </fieldset>
  );
}
