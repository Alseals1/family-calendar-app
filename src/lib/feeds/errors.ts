// The stable error keys a feed refresh can record (calendar_feeds.last_error). The database
// check calendar_feeds_last_error_check and record_calendar_feed_error accept exactly these.

export const FEED_ERROR_KEYS = [
  "unreachable",
  "blocked_address",
  "too_large",
  "not_a_calendar",
  "timeout",
  "too_many_events",
  "http_error",
  "invalid_url",
] as const;

export type FeedErrorKey = (typeof FEED_ERROR_KEYS)[number];

export function isFeedErrorKey(value: unknown): value is FeedErrorKey {
  return typeof value === "string" && (FEED_ERROR_KEYS as readonly string[]).includes(value);
}
