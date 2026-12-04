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

const LINK_CLASS: Record<NavVariant, { base: string; active: string; inactive: string }> = {
  sidebar: {
    base: "flex min-h-11 items-center gap-3 rounded-md px-3 text-sm",
    active: "bg-sidebar-accent font-medium text-sidebar-accent-foreground",
    inactive: "text-sidebar-foreground hover:bg-sidebar-accent/60",
  },
  tabbar: {
    base: "flex min-h-14 flex-col items-center justify-center gap-1 text-xs",
    active: "font-medium text-foreground",
    inactive: "text-muted-foreground",
  },
};

const FOCUS_CLASS =
  "outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-inset";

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
