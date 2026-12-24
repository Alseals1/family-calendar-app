import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { listAssignableMembers } from "@/lib/events/members";
import { listEventsInRange } from "@/lib/events/queries";
import { listFamilyFeeds } from "@/lib/feeds/queries";
import { buildNotifications, type ReminderAlert, type ReminderNotification } from "./notifications";

const DAY_MS = 86_400_000;

/**
 * What this device has not shown yet, as text. take_my_reminders gives ids and dates for the
 * signed-in adult's own device; the events are then read like any screen's, under row level
 * security, so the text can never hold an event this adult may not see.
 */
export async function getPendingReminders(
  supabase: SupabaseClient<Database>,
  timeZone: string,
  now: Date,
): Promise<ReminderNotification[]> {
  const { data, error } = await supabase.rpc("take_my_reminders");
  if (error) throw new Error(error.message);
  if (!data || data.length === 0) return [];
  // The generated types do not say that these columns can be null.
  const alerts: ReminderAlert[] = data.map((row) => ({
    kind: row.kind === "digest" ? "digest" : "event",
    rootEventId: row.root_event_id as string | null,
    occurrenceDate: row.occurrence_date as string | null,
    localDate: row.local_date as string | null,
    dueAt: row.due_at,
  }));

  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return [];

  // An alert is at most a day ahead of its event, and a digest covers one local day.
  const due = alerts.map((alert) => Date.parse(alert.dueAt));
  const range = { start: new Date(Math.min(...due) - DAY_MS), end: new Date(Math.max(...due) + 2 * DAY_MS) };
  const [events, members, feeds] = await Promise.all([
    listEventsInRange(supabase, range),
    listAssignableMembers(supabase),
    alerts.some((alert) => alert.kind === "digest") ? listFamilyFeeds(supabase) : [],
  ]);
  return buildNotifications({
    alerts,
    events,
    members,
    me: user.id,
    feedRefreshedAt: new Map(feeds.map((feed) => [feed.id, feed.lastRefreshedAt])),
    timeZone,
    now,
  });
}
