"use client";

import { Plus } from "lucide-react";
import { usePathname } from "next/navigation";
import { Button } from "@/components/ui/button";
import { HOME_SCREEN_PATH } from "@/lib/auth/redirects";
import { EVENT_COPY } from "@/lib/copy";
import { useNewEvent } from "./new-event-context";

/** The screens whose sidebar shows New event. Other screens keep their header button (T26). */
const NEW_EVENT_PATHS: readonly string[] = [HOME_SCREEN_PATH];

/**
 * The desktop + Event (DESIGN.md, Components): a full-width primary button at the top of the sidebar.
 * It follows the pathname, so it is in the server HTML and nothing shifts, and it stays disabled
 * until the screen registers what it opens. It has no shadow: only the phone pill floats.
 */
export function SidebarNewEvent() {
  const pathname = usePathname();
  const open = useNewEvent();
  if (!NEW_EVENT_PATHS.includes(pathname)) return null;
  return (
    <Button width="full" disabled={!open} onClick={() => open?.()}>
      <Plus aria-hidden="true" className="size-4" />
      {EVENT_COPY.newEventButton}
    </Button>
  );
}
