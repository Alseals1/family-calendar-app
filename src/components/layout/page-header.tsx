import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { MASTHEAD_RULE_CLASS, MASTHEAD_TITLE_CLASS } from "./masthead";

export function PageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: ReactNode;
}) {
  return (
    <header className={cn("flex flex-wrap items-end justify-between gap-x-4 gap-y-3", MASTHEAD_RULE_CLASS)}>
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className={cn("break-words", MASTHEAD_TITLE_CLASS)}>{title}</h1>
        {description ? <p className="text-muted-foreground">{description}</p> : null}
      </div>
      {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
    </header>
  );
}
