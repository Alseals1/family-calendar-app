import { House, WifiOff } from "lucide-react";
import { DISPLAY_COPY } from "@/lib/copy";
import { formatUpdated } from "@/lib/display/link-times";

type DisplayFooterProps = { updatedAt: Date; offline: boolean; now: Date; timeZone: string };

/** Why an adult's own events are missing, and how old the screen is. */
export function DisplayFooter({ updatedAt, offline, now, timeZone }: DisplayFooterProps) {
  const time = formatUpdated(updatedAt, now, timeZone);
  return (
    <footer className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t border-border pt-2 text-sm text-muted-foreground">
      <p className="flex items-center gap-1.5">
        <House aria-hidden="true" className="size-4" />
        <span>{DISPLAY_COPY.familyOnly}</span>
      </p>
      <p className="flex items-center gap-1.5">
        {offline ? <WifiOff aria-hidden="true" className="size-4" /> : null}
        <span>{offline ? DISPLAY_COPY.offline(time) : DISPLAY_COPY.updated(time)}</span>
      </p>
    </footer>
  );
}
