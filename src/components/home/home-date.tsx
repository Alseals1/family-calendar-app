/**
 * The Home date block: weekday, the day number in the display face, and the month. The key is a
 * calendar date (YYYY-MM-DD), so it is read as UTC to keep the date the same in every zone.
 */
const WEEKDAY = new Intl.DateTimeFormat("en-US", { weekday: "long", timeZone: "UTC" });
const MONTH = new Intl.DateTimeFormat("en-US", { month: "long", timeZone: "UTC" });

export function HomeDate({ dateKey }: { dateKey: string }) {
  const [year, month, day] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    <div className="flex items-baseline gap-3">
      <span className="font-display-date text-3xl leading-none">{String(day)}</span>
      <div className="flex flex-col">
        <span className="text-lg font-semibold">{WEEKDAY.format(date)}</span>
        <span className="text-muted-foreground">{MONTH.format(date)}</span>
      </div>
    </div>
  );
}
