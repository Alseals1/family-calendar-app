import { readableTextColor } from "@/lib/colors/contrast";
import { initials } from "@/lib/family/initials";

type MemberAvatarProps = { name: string; color: string; avatarUrl: string | null };

/**
 * A member's photo, or their initials on their color (MEM-4). Decorative: the name is always
 * written next to it.
 */
export function MemberAvatar({ name, color, avatarUrl }: MemberAvatarProps) {
  return (
    <span
      data-avatar=""
      aria-hidden="true"
      className="flex size-10 shrink-0 items-center justify-center overflow-hidden rounded-full text-sm font-medium"
      style={{ backgroundColor: color, color: readableTextColor(color) }}
    >
      {avatarUrl ? (
        // A plain <img>: the URL is a short-lived signed URL for a private bucket, which
        // next/image would try to optimise and cache by URL.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={avatarUrl} alt="" className="size-full object-cover" />
      ) : (
        initials(name)
      )}
    </span>
  );
}
