import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import type { DateRange } from "@/lib/dates/ranges";
import { allRows } from "@/lib/supabase/all-rows";
import { addDays, expandOccurrences } from "./recurrence";
import { parseCalendarType, parseRepeatRule, parseVisibility, type CalendarEvent, type Repeat } from "./schema";

// Reads go through row level security: a private event of another adult never comes back, and
// neither does any row of their private series (overrides carry the master's visibility).

const EVENT_COLUMNS =
  "id, family_id, created_by, title, description, location, start_time, end_time, is_all_day, visibility, calendar_type, repeat_rule, repeat_until, repeat_time_zone, series_id, occurrence_date, is_cancelled, feed_id, calendar_feeds(name), event_assignments(family_member_id)";

/** An occurrence lasts at most 28 days (events_monthly_max_28_days), plus a day of zone offset. */
const PAD_DAYS = 29;

type EventRow = Omit<
  CalendarEvent,
  | "assignedMemberIds"
  | "visibility"
  | "calendar_type"
  | "key"
  | "seriesId"
  | "occurrenceDate"
  | "isCancelled"
  | "repeat"
  | "feedId"
  | "feedName"
> & {
  visibility: string;
  calendar_type: string;
  repeat_rule?: string | null;
  repeat_until?: string | null;
  repeat_time_zone?: string | null;
  series_id?: string | null;
  occurrence_date?: string | null;
  is_cancelled?: boolean;
  feed_id?: string | null;
  calendar_feeds?: { name: string } | null;
  event_assignments: { family_member_id: string }[];
};

function repeatOf(row: EventRow): Repeat | null {
  return row.repeat_rule && row.repeat_time_zone
    ? { rule: parseRepeatRule(row.repeat_rule), until: row.repeat_until ?? null, timeZone: row.repeat_time_zone }
    : null;
}

/** The app's event for a database row. Also used for the wall display's rows (T34). */
export function toCalendarEvent(row: EventRow): CalendarEvent {
  const repeat = repeatOf(row);
  const seriesId = row.series_id ?? (repeat ? row.id : null);
  const occurrenceDate = row.occurrence_date ?? null;
  return {
    id: row.id,
    family_id: row.family_id,
    created_by: row.created_by,
    title: row.title,
    description: row.description,
    location: row.location,
    start_time: row.start_time,
    end_time: row.end_time,
    is_all_day: row.is_all_day,
    visibility: parseVisibility(row.visibility),
    calendar_type: parseCalendarType(row.calendar_type),
    assignedMemberIds: row.event_assignments.map((a) => a.family_member_id),
    key: row.series_id && occurrenceDate ? `${row.series_id}:${occurrenceDate}` : row.id,
    seriesId,
    occurrenceDate,
    isCancelled: row.is_cancelled ?? false,
    repeat,
    feedId: row.feed_id ?? null,
    feedName: row.feed_id ? (row.calendar_feeds?.name ?? null) : null,
  };
}

function toEvents(data: unknown[] | null): CalendarEvent[] {
  return (data ?? []).map((row) => toCalendarEvent(row as EventRow));
}

/** Events and occurrences overlapping the half-open range, earliest first, each with a unique key. */
export async function listEventsInRange(
  supabase: SupabaseClient<Database>,
  range: DateRange,
): Promise<CalendarEvent[]> {
  const start = range.start.toISOString();
  const end = range.end.toISOString();
  const padFrom = addDays(start.slice(0, 10), -PAD_DAYS);
  const padTo = addDays(end.slice(0, 10), PAD_DAYS);

  // Subscribed calendars can put more events in a range than one request returns, so each query is
  // read in pages, in a stable order (the id breaks ties).
  const [singles, masters, overrides] = await Promise.all([
    allRows((from, to) =>
      supabase
        .from("events")
        .select(EVENT_COLUMNS)
        .is("repeat_rule", null)
        .is("series_id", null)
        .lt("start_time", end)
        .gt("end_time", start)
        .order("start_time")
        .order("id")
        .range(from, to),
    ),
    allRows((from, to) =>
      supabase
        .from("events")
        .select(EVENT_COLUMNS)
        .not("repeat_rule", "is", null)
        .lt("start_time", end)
        .or(`repeat_until.is.null,repeat_until.gte.${padFrom}`)
        .order("start_time")
        .order("id")
        .range(from, to),
    ),
    // Overrides shown in the range, and those whose date is in it (they replace a generated
    // occurrence even when they were moved elsewhere).
    allRows((from, to) =>
      supabase
        .from("events")
        .select(EVENT_COLUMNS)
        .not("series_id", "is", null)
        .or(`and(start_time.lt.${end},end_time.gt.${start}),and(occurrence_date.gte.${padFrom},occurrence_date.lte.${padTo})`)
        .order("start_time")
        .order("id")
        .range(from, to),
    ),
  ]);

  const masterRows = toEvents(masters);
  const overrideRows = toEvents(overrides);

  // An override moved far from its series' window still needs its series' rule for the label.
  const known = new Map(masterRows.map((m) => [m.id, m]));
  const missing = [...new Set(overrideRows.map((o) => o.seriesId as string))].filter((id) => !known.has(id));
  if (missing.length > 0) {
    const { data, error } = await supabase.from("events").select(EVENT_COLUMNS).in("id", missing);
    if (error) throw new Error(error.message);
    for (const m of toEvents(data)) known.set(m.id, m);
  }
  const withRepeat = overrideRows.map((o) => ({ ...o, repeat: known.get(o.seriesId as string)?.repeat ?? null }));

  return expandOccurrences({ singles: toEvents(singles), masters: masterRows, overrides: withRepeat }, range);
}

/** One event row the viewer may see, or null when it does not exist or is not visible to them. */
export async function getEvent(
  supabase: SupabaseClient<Database>,
  id: string,
): Promise<CalendarEvent | null> {
  const { data, error } = await supabase.from("events").select(EVENT_COLUMNS).eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? toCalendarEvent(data as EventRow) : null;
}
