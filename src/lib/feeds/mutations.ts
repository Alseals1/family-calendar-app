import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { myFamilyId } from "@/lib/auth/family";
import { FEED_COPY } from "@/lib/copy";
import type { FeedErrorKey } from "./errors";
import { parseFeed, type ImportedEventInput } from "./ics";
import { safeFetchText, testOriginFromEnv, type SafeFetchResult } from "./safe-fetch";
import type { AddFeedInput } from "./schemas";
import { isSameFeedUrl } from "./url";

// Writes for calendar subscriptions (T23, #78; D-31, D-32, D-34). Like the events mutations they
// take the Supabase client, so the actions pass the request's client and the integration test a
// signed-in local user. RLS is the guard; the checks here give clear messages.
//
// The feed URL is read only inside refreshFeed, which hands it to the fetcher, and addFeed, which
// only compares it with the new link. It is never returned, logged or put in an error.

type Client = SupabaseClient<Database>;

export type FeedActionResult = { status: "ok"; id: string; changed: number } | { status: "error"; formError: string };

/** Adding also has a middle outcome: the feed is saved, but its first refresh failed. */
export type AddFeedResult = FeedActionResult | { status: "unread"; id: string; reason: string };

export type FeedDeps = {
  now?: () => Date;
  fetchText?: (url: string) => Promise<SafeFetchResult>;
};

/** D-31: "Refresh now" at most once per 5 minutes per feed. */
export const REFRESH_MIN_INTERVAL_MS = 5 * 60_000;
/** D-31: the automatic refresh picks the viewer's feeds not tried for 6 hours. */
export const STALE_AFTER_MS = 6 * 60 * 60_000;
/** At most this many feeds per automatic refresh, one at a time, to stay inside one request's time. */
export const STALE_BATCH = 3;

const failure = (formError: string): FeedActionResult => ({ status: "error", formError });

function defaultFetch(url: string): Promise<SafeFetchResult> {
  return safeFetchText(url, { testOrigin: testOriginFromEnv() });
}

async function userId(supabase: Client): Promise<string | null> {
  const { data } = await supabase.auth.getUser();
  return data.user?.id ?? null;
}

function toPayload(events: ImportedEventInput[]) {
  return events.map((e) => ({
    uid: e.uid,
    recurrence_id: e.recurrenceId,
    title: e.title,
    description: e.description,
    location: e.location,
    start_time: e.startTime,
    end_time: e.endTime,
    is_all_day: e.isAllDay,
  }));
}

async function recordError(supabase: Client, feedId: string, key: FeedErrorKey): Promise<FeedActionResult> {
  await supabase.rpc("record_calendar_feed_error", { p_feed_id: feedId, p_error: key });
  return failure(FEED_COPY.errors[key]);
}

/** Fetches, parses and stores one of the caller's feeds. */
export async function refreshFeed(
  supabase: Client,
  feedId: string,
  timeZone: string,
  deps: FeedDeps = {},
): Promise<FeedActionResult> {
  const uid = await userId(supabase);
  if (!uid) return failure(FEED_COPY.notSignedIn);
  const now = (deps.now ?? (() => new Date()))();

  const { data: feed } = await supabase
    .from("calendar_feeds")
    .select("id, created_by, last_attempt_at")
    .eq("id", feedId)
    .maybeSingle();
  if (!feed) return failure(FEED_COPY.notFound);
  if (feed.created_by !== uid) return failure(FEED_COPY.notYours);
  if (feed.last_attempt_at) {
    const wait = Date.parse(feed.last_attempt_at) + REFRESH_MIN_INTERVAL_MS - now.getTime();
    if (wait > 0) return failure(FEED_COPY.tooSoon(Math.ceil(wait / 60_000)));
  }

  const { data: source } = await supabase.from("calendar_feed_sources").select("url").eq("feed_id", feedId).maybeSingle();
  if (!source) return failure(FEED_COPY.notFound);

  const fetched = await (deps.fetchText ?? defaultFetch)(source.url);
  if (!fetched.ok) return recordError(supabase, feedId, fetched.error);

  const parsed = parseFeed(fetched.text, { now, fallbackTimeZone: timeZone });
  if (!parsed.ok) return recordError(supabase, feedId, parsed.error);

  const { data, error } = await supabase.rpc("refresh_calendar_feed", {
    p_feed_id: feedId,
    p_events: toPayload(parsed.events),
    p_fetched_at: now.toISOString(),
  });
  if (error) {
    if (error.message === "too_many_events") return recordError(supabase, feedId, "too_many_events");
    return failure(FEED_COPY.refreshFailed);
  }
  return { status: "ok", id: feedId, changed: typeof data === "number" ? data : 0 };
}

/** D-31: the browser's automatic refresh after Home or Calendar loads. Never throws. */
export async function refreshStaleFeeds(
  supabase: Client,
  timeZone: string,
  deps: FeedDeps = {},
): Promise<{ refreshed: number; changed: number }> {
  const uid = await userId(supabase);
  if (!uid) return { refreshed: 0, changed: 0 };
  const now = (deps.now ?? (() => new Date()))();
  const staleBefore = new Date(now.getTime() - STALE_AFTER_MS).toISOString();

  const { data, error } = await supabase
    .from("calendar_feeds")
    .select("id")
    .eq("created_by", uid)
    .or(`last_attempt_at.is.null,last_attempt_at.lt.${staleBefore}`)
    .order("last_attempt_at", { ascending: true, nullsFirst: true })
    .limit(STALE_BATCH);
  if (error || !data) return { refreshed: 0, changed: 0 };

  let changed = 0;
  let refreshed = 0;
  for (const { id } of data) {
    try {
      const result = await refreshFeed(supabase, id, timeZone, deps);
      refreshed += 1;
      if (result.status === "ok") changed += result.changed;
    } catch {
      // One feed failing must not stop the others or the page.
    }
  }
  return { refreshed, changed };
}

/** Adds a feed and its URL for the caller, then refreshes it once. */
export async function addFeed(
  supabase: Client,
  input: AddFeedInput,
  timeZone: string,
  deps: FeedDeps = {},
): Promise<AddFeedResult> {
  const uid = await userId(supabase);
  if (!uid) return failure(FEED_COPY.notSignedIn);
  const familyId = await myFamilyId(supabase, uid);
  if (!familyId) return failure(FEED_COPY.noFamily);

  // Only the caller's own links: another adult's are never compared (D-32). Compared here, not in a
  // query filter, because filters travel in the request URL and could be logged.
  const { data: mine, error: mineError } = await supabase
    .from("calendar_feed_sources")
    .select("url, calendar_feeds(name)")
    .eq("created_by", uid)
    .eq("family_id", familyId);
  if (mineError || !mine) return failure(FEED_COPY.addFailed);
  const same = mine.find((row) => isSameFeedUrl(row.url, input.url));
  if (same) return failure(FEED_COPY.alreadyAdded(same.calendar_feeds.name));

  const { data: feed, error } = await supabase
    .from("calendar_feeds")
    .insert({ family_id: familyId, created_by: uid, name: input.name })
    .select("id")
    .single();
  if (error || !feed) {
    return failure(error?.message === "too_many_feeds" ? FEED_COPY.tooManyFeeds : FEED_COPY.addFailed);
  }

  const { error: sourceError } = await supabase
    .from("calendar_feed_sources")
    .insert({ feed_id: feed.id, family_id: familyId, created_by: uid, url: input.url });
  if (sourceError) {
    // Do not leave a feed behind that can never be refreshed.
    await supabase.from("calendar_feeds").delete().eq("id", feed.id);
    return failure(FEED_COPY.addFailed);
  }

  // A failed first refresh keeps the feed: its error shows on it, and Refresh now retries.
  const refreshed = await refreshFeed(supabase, feed.id, timeZone, deps);
  if (refreshed.status === "error") return { status: "unread", id: feed.id, reason: refreshed.formError };
  return refreshed;
}

/** Renames one of the caller's feeds (column grant: name only; RLS: creator only). */
export async function renameFeed(supabase: Client, feedId: string, name: string): Promise<FeedActionResult> {
  const { data, error } = await supabase.from("calendar_feeds").update({ name }).eq("id", feedId).select("id");
  if (error) return failure(FEED_COPY.renameFailed);
  if (!data || data.length === 0) return failure(FEED_COPY.notYours);
  return { status: "ok", id: feedId, changed: 0 };
}

/** Removes one of the caller's feeds; its URL, imported events and their assignments cascade. */
export async function removeFeed(supabase: Client, feedId: string): Promise<FeedActionResult> {
  const { data, error } = await supabase.from("calendar_feeds").delete().eq("id", feedId).select("id");
  if (error) return failure(FEED_COPY.removeFailed);
  if (!data || data.length === 0) return failure(FEED_COPY.notYours);
  return { status: "ok", id: feedId, changed: 0 };
}
