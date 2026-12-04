import type { CalendarScope } from "@/lib/events/defaults";

export type CalendarFilters = { scope: CalendarScope; memberIds: string[] };

/** The scopes in the order the switcher shows them (CAL-4). */
export const CALENDAR_SCOPES: CalendarScope[] = ["my", "family", "all"];

export const DEFAULT_FILTERS: CalendarFilters = { scope: "all", memberIds: [] };

/** The scope a `?scope=` value names; All visible for a missing or unknown value. */
export function parseScope(value: string | null | undefined): CalendarScope {
  return value === "my" || value === "family" ? value : "all";
}

/** The members a `?members=` value names: known ids only, no duplicates, in the order of `members`. */
export function parseMemberIds(value: string | null | undefined, members: { id: string }[]): string[] {
  const named = new Set((value ?? "").split(","));
  return members.filter((member) => named.has(member.id)).map((member) => member.id);
}

/** The `scope` and `members` params for `filters`. A default is left out. */
export function filterParams(filters: CalendarFilters): URLSearchParams {
  const params = new URLSearchParams();
  if (filters.scope !== DEFAULT_FILTERS.scope) params.set("scope", filters.scope);
  if (filters.memberIds.length > 0) params.set("members", filters.memberIds.join(","));
  return params;
}

/** Sets or removes `scope` and `members` on `params` in place, and returns the query string. */
function applyFilters(params: URLSearchParams, filters: CalendarFilters): string {
  const wanted = filterParams(filters);
  for (const key of ["scope", "members"]) {
    const value = wanted.get(key);
    if (value === null) params.delete(key);
    else params.set(key, value);
  }
  // Commas separate ids and are safe in a query string, so keep them readable.
  return params.toString().replace(/%2C/g, ",");
}

/** `href` (a path with an optional query) with the filters added, overwritten or removed. */
export function withFilters(href: string, filters: CalendarFilters): string {
  const [path, query = ""] = href.split("?");
  const search = applyFilters(new URLSearchParams(query), filters);
  return search ? `${path}?${search}` : path;
}

/** The URL for the current page with new filters: every other param (`view`, `month`, `date`) is kept. */
export function filtersHref(pathname: string, current: URLSearchParams, filters: CalendarFilters): string {
  const search = applyFilters(new URLSearchParams(current), filters);
  return search ? `${pathname}?${search}` : pathname;
}
