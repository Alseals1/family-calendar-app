"use client";

import { MemberToggleChip } from "@/components/members/member-toggle-chip";
import { Button } from "@/components/ui/button";
import { CALENDAR_COPY } from "@/lib/copy";
import type { AssignableMember } from "@/lib/events/members";

type MemberFilterProps = {
  members: AssignableMember[];
  /** The ids of the selected members. None means everyone. */
  value: string[];
  onChange: (ids: string[]) => void;
};

/**
 * Member filter chips (CAL-5), each in the member's color. One scrolling row on a phone, wrapping
 * from `sm`. Hidden for a family of one: there is nobody to filter by.
 */
export function MemberFilter({ members, value, onChange }: MemberFilterProps) {
  if (members.length < 2) return null;
  const chosen = new Set(value);
  const toggle = (id: string) => onChange(chosen.has(id) ? value.filter((v) => v !== id) : [...value, id]);
  return (
    <fieldset className="flex min-w-0 flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">{CALENDAR_COPY.memberFilterLabel}</legend>
      <div className="flex items-center gap-2 overflow-x-auto p-1 sm:flex-wrap sm:overflow-visible">
        {members.map((member) => (
          <MemberToggleChip key={member.id} member={member} selected={chosen.has(member.id)} onToggle={() => toggle(member.id)} />
        ))}
        {value.length > 0 ? (
          <Button type="button" variant="outline" className="shrink-0" onClick={() => onChange([])}>
            {CALENDAR_COPY.showEveryone}
          </Button>
        ) : null}
      </div>
    </fieldset>
  );
}
