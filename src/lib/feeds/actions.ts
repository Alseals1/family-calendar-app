"use server";

import { revalidatePath } from "next/cache";
import { CALENDAR_PATH, HOME_SCREEN_PATH, SETTINGS_PATH } from "@/lib/auth/redirects";
import { fieldErrors } from "@/lib/auth/schemas";
import { FEED_COPY } from "@/lib/copy";
import { createClient } from "@/lib/supabase/server";
import { addFeed, refreshFeed, refreshStaleFeeds, removeFeed, renameFeed, type FeedActionResult } from "./mutations";
import { addFeedSchemaFor, feedIdSchema, renameFeedSchema, timeZoneSchema } from "./schemas";
import { testOriginFromEnv } from "./test-origin";

// Thin layer: validate with the shared zod schemas, then call the mutation with the request's
// client. RLS, the RPCs and the database checks are the other lines.

export type FeedFormResult =
  | FeedActionResult
  | { status: "error"; formError?: string; fieldErrors: Partial<Record<"name" | "url", string>> };

const notFound: FeedActionResult = { status: "error", formError: FEED_COPY.notFound };

function revalidate() {
  revalidatePath(SETTINGS_PATH);
  revalidatePath(CALENDAR_PATH);
  revalidatePath(HOME_SCREEN_PATH);
}

function done<T extends { status: string }>(result: T): T {
  if (result.status === "ok") revalidate();
  return result;
}

/** A missing or unknown zone falls back to UTC; it only matters for floating feed times. */
function zoneOf(timeZone: unknown): string {
  const parsed = timeZoneSchema.safeParse(timeZone);
  return parsed.success ? parsed.data : "UTC";
}

export async function addFeedAction(input: unknown, timeZone: unknown): Promise<FeedFormResult> {
  const parsed = addFeedSchemaFor(testOriginFromEnv()).safeParse(input);
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrors(parsed) };
  return done(await addFeed(await createClient(), parsed.data, zoneOf(timeZone)));
}

export async function renameFeedAction(input: unknown): Promise<FeedFormResult> {
  const parsed = renameFeedSchema.safeParse(input);
  if (!parsed.success) {
    const errors = fieldErrors(parsed);
    return errors.id ? notFound : { status: "error", fieldErrors: { name: errors.name } };
  }
  return done(await renameFeed(await createClient(), parsed.data.id, parsed.data.name));
}

export async function removeFeedAction(id: unknown): Promise<FeedActionResult> {
  const parsed = feedIdSchema.safeParse(id);
  if (!parsed.success) return notFound;
  return done(await removeFeed(await createClient(), parsed.data));
}

/** "Refresh now" (D-31). The page is revalidated even on a failed fetch, so its error shows. */
export async function refreshFeedAction(id: unknown, timeZone: unknown): Promise<FeedActionResult> {
  const parsed = feedIdSchema.safeParse(id);
  if (!parsed.success) return notFound;
  const result = await refreshFeed(await createClient(), parsed.data, zoneOf(timeZone));
  revalidate();
  return result;
}

/** The automatic refresh after Home or Calendar loads (D-31). Returns whether anything changed. */
export async function refreshStaleFeedsAction(timeZone: unknown): Promise<{ changed: boolean }> {
  const { refreshed, changed } = await refreshStaleFeeds(await createClient(), zoneOf(timeZone));
  if (refreshed > 0) revalidatePath(SETTINGS_PATH);
  return { changed: changed > 0 };
}
