import { CALENDAR_PATH, FAMILY_PATH, HOME_SCREEN_PATH, SETTINGS_PATH } from "@/lib/auth/redirects";
import { NAV_COPY } from "@/lib/copy";

/** The signed-in screens, in nav order. Icons live in the component so this stays React-free. */
export const NAV_ITEMS = [
  { id: "home", href: HOME_SCREEN_PATH, label: NAV_COPY.home },
  { id: "calendar", href: CALENDAR_PATH, label: NAV_COPY.calendar },
  { id: "family", href: FAMILY_PATH, label: NAV_COPY.family },
  { id: "settings", href: SETTINGS_PATH, label: NAV_COPY.settings },
] as const;

export type NavItemId = (typeof NAV_ITEMS)[number]["id"];

/** An item is active on its own path and on any path below it, but not on a mere prefix. */
export function isNavItemActive(pathname: string, href: string): boolean {
  return pathname === href || pathname.startsWith(`${href}/`);
}
