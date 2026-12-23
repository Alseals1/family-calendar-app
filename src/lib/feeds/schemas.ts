import { z } from "zod";
import { FEED_COPY } from "@/lib/copy";
import { isTimeZone } from "@/lib/events/schema";
import { FEED_URL_MAX, normalizeFeedUrl, validateFeedUrl } from "./url";

// Shared by the Settings forms and the server actions. The database checks are the third line
// (calendar_feeds_name_length, calendar_feed_sources_url_length).

export const FEED_NAME_MAX = 80;

const nameSchema = z
  .string({ error: FEED_COPY.nameRequired })
  .trim()
  .min(1, { error: FEED_COPY.nameRequired })
  .max(FEED_NAME_MAX, { error: FEED_COPY.nameTooLong });

// The message is fixed copy, so a refused URL (which may carry a secret token) is never echoed.
function urlSchemaFor(testOrigin: string | null) {
  return z
    .string({ error: FEED_COPY.urlInvalid })
    .trim()
    .max(FEED_URL_MAX, { error: FEED_COPY.urlInvalid })
    .refine((value) => validateFeedUrl(value, testOrigin).ok, { error: FEED_COPY.urlInvalid })
    .transform(normalizeFeedUrl);
}

/** The add form's schema. `testOrigin` comes from testOriginFromEnv() on the server, and is null in production. */
export function addFeedSchemaFor(testOrigin: string | null) {
  return z.object({ name: nameSchema, url: urlSchemaFor(testOrigin) });
}

export const addFeedSchema = addFeedSchemaFor(null);
export type AddFeedInput = z.output<typeof addFeedSchema>;

export const feedIdSchema = z.uuid();

export const renameFeedSchema = z.object({ id: feedIdSchema, name: nameSchema });

/** The browser's zone, used for floating feed times when the feed names none (criterion 9). */
export const timeZoneSchema = z.string().refine(isTimeZone);

/** A missing or unknown zone falls back to UTC; it only matters for floating feed times. */
export function timeZoneOrUtc(timeZone: unknown): string {
  const parsed = timeZoneSchema.safeParse(timeZone);
  return parsed.success ? parsed.data : "UTC";
}
