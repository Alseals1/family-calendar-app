import { Check } from "lucide-react";
import { readableTextColor } from "@/lib/colors/contrast";
import type { AssignableMember } from "@/lib/events/members";
import { cn } from "@/lib/utils";

type MemberToggleChipProps = {
  member: AssignableMember;
  selected: boolean;
  onToggle: () => void;
};

/**
 * One member as a native checkbox shown as a chip: filled with their calendar color and a check
 * mark when chosen, an outline with a color dot when not, so the state never depends on color alone.
 * The color is data, so it is an inline style.
 */
export function MemberToggleChip({ member, selected, onToggle }: MemberToggleChipProps) {
  return (
    <label
      style={
        selected ? { backgroundColor: member.calendar_color, color: readableTextColor(member.calendar_color) } : undefined
      }
      className={cn(
        "relative flex min-h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border border-border px-4 text-sm font-medium has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/50",
        selected && "border-transparent",
      )}
    >
      <input
        type="checkbox"
        checked={selected}
        onChange={onToggle}
        className="peer absolute inset-0 size-full cursor-pointer appearance-none rounded-full"
      />
      {selected ? (
        <Check aria-hidden="true" className="size-4 shrink-0" />
      ) : (
        <span aria-hidden="true" className="size-3 shrink-0 rounded-full" style={{ backgroundColor: member.calendar_color }} />
      )}
      {member.member_name}
    </label>
  );
}
