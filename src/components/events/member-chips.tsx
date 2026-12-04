import { readableTextColor } from "@/lib/colors/contrast";
import { EVENT_COPY } from "@/lib/copy";
import type { AssignableMember } from "@/lib/events/members";
import { cn } from "@/lib/utils";

type MemberChipsProps = {
  members: AssignableMember[];
  value: string[];
  onChange: (ids: string[]) => void;
};

/**
 * Who an event is for. Each member is a native checkbox shown as a chip: filled with their calendar
 * color when chosen, an outline with a color dot when not. The color is data, so it is an inline style.
 */
export function MemberChips({ members, value, onChange }: MemberChipsProps) {
  if (members.length === 0) return null;
  const chosen = new Set(value);
  const toggle = (id: string) => onChange(chosen.has(id) ? value.filter((v) => v !== id) : [...value, id]);
  return (
    <fieldset className="flex flex-col gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">{EVENT_COPY.membersLabel}</legend>
      <div className="flex flex-wrap gap-2">
        {members.map((member) => {
          const selected = chosen.has(member.id);
          return (
            <label
              key={member.id}
              style={
                selected
                  ? { backgroundColor: member.calendar_color, color: readableTextColor(member.calendar_color) }
                  : undefined
              }
              className={cn(
                "relative flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-border px-4 text-sm font-medium has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
                selected && "border-transparent",
              )}
            >
              <input
                type="checkbox"
                checked={selected}
                onChange={() => toggle(member.id)}
                className="peer absolute inset-0 size-full cursor-pointer appearance-none rounded-full"
              />
              {selected ? null : (
                <span
                  aria-hidden="true"
                  className="size-3 shrink-0 rounded-full"
                  style={{ backgroundColor: member.calendar_color }}
                />
              )}
              {member.member_name}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}
