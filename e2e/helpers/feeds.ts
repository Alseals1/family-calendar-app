import { signInToApi } from "./api";

/**
 * Subscribes the adult's family to `url` without the first refresh, so the feed counts as stale
 * (never tried) the next time Home or Calendar loads. As the signed-in adult, through RLS.
 * Returns a function that removes the feed: the pgTAP files count every feed in the local database.
 */
export async function addStaleFeed(
  credentials: { email: string; password: string },
  { name, url }: { name: string; url: string },
): Promise<() => Promise<void>> {
  const { client, userId, familyId } = await signInToApi(credentials);
  const owner = { family_id: familyId, created_by: userId };
  const feed = await client.from("calendar_feeds").insert({ ...owner, name }).select("id").single();
  if (feed.error) throw feed.error;
  const source = await client.from("calendar_feed_sources").insert({ ...owner, feed_id: feed.data.id, url });
  if (source.error) throw source.error;
  return async () => {
    const removed = await client.from("calendar_feeds").delete().eq("id", feed.data.id);
    if (removed.error) throw removed.error;
  };
}
