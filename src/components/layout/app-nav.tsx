"use client";

import { usePathname } from "next/navigation";
import { APP_NAME, NAV_COPY } from "@/lib/copy";
import { NavLinks } from "./nav-links";
import { SidebarNewEvent } from "./sidebar-new-event";

/**
 * The main navigation. The shell renders it twice and Tailwind breakpoints show one:
 * `hidden`/`md:hidden` is display:none, so the other leaves the accessibility tree.
 */
export function AppNav({ variant }: { variant: "sidebar" | "tabbar" }) {
  const pathname = usePathname();

  if (variant === "sidebar") {
    return (
      <nav
        aria-label={NAV_COPY.mainLabel}
        className="sticky top-0 hidden h-dvh w-55 shrink-0 flex-col gap-6 border-r border-sidebar-border bg-sidebar p-4 text-sidebar-foreground md:flex"
      >
        <p className="px-3 pt-2 text-lg font-extrabold tracking-tight">{APP_NAME}</p>
        <SidebarNewEvent />
        <NavLinks pathname={pathname} variant="sidebar" />
      </nav>
    );
  }

  return (
    <nav
      aria-label={NAV_COPY.mainLabel}
      className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-surface md:hidden"
    >
      <NavLinks pathname={pathname} variant="tabbar" />
    </nav>
  );
}
