import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

/** A quiet empty state: a plain muted icon (no tile), a Fraunces title and a muted line of help. */
export function EmptyState({
  icon: Icon,
  title,
  body,
  action,
}: {
  icon: LucideIcon;
  title: string;
  body: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center gap-3 px-4 py-12 text-center">
      <Icon aria-hidden="true" className="size-6 text-muted-foreground" />
      <h2 className="font-display text-lg font-semibold">{title}</h2>
      <p className="max-w-sm text-muted-foreground">{body}</p>
      {action ? <div className="pt-1">{action}</div> : null}
    </div>
  );
}
