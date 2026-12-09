import { CalendarDays, House, Settings, Users, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { isNavItemActive, NAV_ITEMS, type NavItemId } from "@/lib/navigation/nav-items";
import { cn } from "@/lib/utils";

const ICONS: Record<NavItemId, LucideIcon> = {
  home: House,
  calendar: CalendarDays,
  family: Users,
  settings: Settings,
};

type NavVariant = "sidebar" | "tabbar";

const LIST_CLASS: Record<NavVariant, string> = {
  sidebar: "flex flex-col gap-1",
  tabbar: "grid grid-cols-4",
};

// DESIGN.md, Components (nav). The selected item is marked by weight, ink and an accent rule (2 px on
// the left in the sidebar, 3 px on top in the tab bar), never by color alone; the rules are
// pseudo-elements, so they add no size.
const LINK_CLASS: Record<NavVariant, { base: string; active: string; inactive: string }> = {
  sidebar: {
    base: "relative flex min-h-11 items-center gap-3 rounded-control px-3 text-sm transition-colors duration-(--duration-fast)",
    active:
      "font-bold text-foreground before:absolute before:inset-y-2 before:left-0 before:w-0.5 before:bg-primary",
    inactive: "text-muted-foreground hover:bg-accent hover:text-foreground",
  },
  tabbar: {
    base: "relative flex min-h-14 flex-col items-center justify-center gap-1 text-xs transition-colors duration-(--duration-fast)",
    active:
      "font-extrabold text-foreground before:absolute before:inset-x-4 before:top-0 before:h-0.75 before:bg-primary",
    inactive: "text-muted-foreground",
  },
};

const FOCUS_CLASS = "focus-ring-inset";

/** The four nav links. Takes the pathname as a prop so it needs no router to render or test. */
export function NavLinks({ pathname, variant }: { pathname: string; variant: NavVariant }) {
  const classes = LINK_CLASS[variant];
  return (
    <ul className={LIST_CLASS[variant]}>
      {NAV_ITEMS.map((item) => {
        const active = isNavItemActive(pathname, item.href);
        const Icon = ICONS[item.id];
        return (
          <li key={item.id}>
            <Link
              href={item.href}
              aria-current={active ? "page" : undefined}
              className={cn(classes.base, active ? classes.active : classes.inactive, FOCUS_CLASS)}
            >
              <Icon aria-hidden="true" className="size-5" />
              <span>{item.label}</span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
