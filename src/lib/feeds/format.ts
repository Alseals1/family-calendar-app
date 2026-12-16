// How a feed's last refresh reads in the viewer's time zone (spec criterion 1), e.g. "Dec 16, 3:00 PM".

export function formatRefreshedAt(iso: string, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(new Date(iso));
}
