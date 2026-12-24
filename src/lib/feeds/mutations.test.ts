import { describe, expect, it, vi } from "vitest";
import { FEED_COPY } from "@/lib/copy";
import { addFeed, refreshFeed, refreshStaleFeeds, removeFeed, renameFeed } from "./mutations";

// Unit tests for the feed rules with a scripted fake client and a fake fetcher. The round trip
// against RLS and a real HTTP server is tests/integration/feeds.test.ts.

type Result = { data?: unknown; error?: { code?: string; message?: string } | null };

const ME = "user-me";
const OTHER = "user-other";
const FAMILY = "family-1";
const FEED = "11111111-1111-4111-8111-111111111111";
const URL_SECRET = "https://school.example.test/secret-token/cal.ics";
const NOW = new Date("2030-01-01T12:00:00.000Z");
const CALENDAR = [
  "BEGIN:VCALENDAR",
  "BEGIN:VEVENT",
  "UID:a@example.test",
  "DTSTART:20300102T100000Z",
  "DTEND:20300102T110000Z",
  "SUMMARY:Open house",
  "END:VEVENT",
  "END:VCALENDAR",
].join("\r\n");

function fakeClient(script: Record<string, Result[]>, user: { id: string } | null = { id: ME }) {
  const calls: string[] = [];
  const payloads: { key: string; payload: unknown }[] = [];
  const rpcs: { name: string; args: Record<string, unknown> }[] = [];
  const queues = Object.fromEntries(Object.entries(script).map(([k, v]) => [k, [...v]]));
  const client = {
    auth: { getUser: async () => ({ data: { user } }) },
    rpc(name: string, args: Record<string, unknown>) {
      rpcs.push({ name, args });
      const next = queues[`rpc.${name}`]?.shift();
      if (!next) throw new Error(`Unscripted rpc: ${name}`);
      return Promise.resolve(next);
    },
    from(table: string) {
      let op = "select";
      const builder: Record<string, unknown> = {};
      const chain = () => builder;
      for (const method of ["select", "eq", "is", "in", "or", "lt", "order", "limit", "single", "maybeSingle"]) {
        builder[method] = chain;
      }
      builder.insert = (payload: unknown) => ((op = "insert"), payloads.push({ key: `${table}.insert`, payload }), builder);
      builder.update = (payload: unknown) => ((op = "update"), payloads.push({ key: `${table}.update`, payload }), builder);
      builder.delete = () => ((op = "delete"), builder);
      builder.then = (resolve: (value: Result) => unknown) => {
        calls.push(`${table}.${op}`);
        const next = queues[`${table}.${op}`]?.shift();
        if (!next) throw new Error(`Unscripted call: ${table}.${op}`);
        return resolve(next);
      };
      return builder;
    },
  };
  return { client: client as never, calls, payloads, rpcs };
}

const inFamily = { "family_members.select": [{ data: [{ family_id: FAMILY }], error: null }] };

function feedRow(over: Record<string, unknown> = {}) {
  return { id: FEED, created_by: ME, last_attempt_at: null, ...over };
}

function fetcher(result: { ok: true; text: string } | { ok: false; error: string }) {
  return vi.fn(async (url: string) => (url ? result : result) as never);
}

describe("refreshFeed", () => {
  it("fetches, parses and stores the feed through refresh_calendar_feed", async () => {
    const { client, rpcs } = fakeClient({
      "calendar_feeds.select": [{ data: feedRow({ last_attempt_at: "2030-01-01T11:00:00.000Z" }), error: null }],
      "calendar_feed_sources.select": [{ data: { url: URL_SECRET }, error: null }],
      "rpc.refresh_calendar_feed": [{ data: 1, error: null }],
    });
    const fetchText = fetcher({ ok: true, text: CALENDAR });
    const result = await refreshFeed(client, FEED, "America/Chicago", { now: () => NOW, fetchText });
    expect(result).toEqual({ status: "ok", id: FEED, changed: 1 });
    expect(fetchText).toHaveBeenCalledWith(URL_SECRET);
    expect(rpcs).toEqual([
      {
        name: "refresh_calendar_feed",
        args: {
          p_feed_id: FEED,
          p_fetched_at: NOW.toISOString(),
          p_events: [
            {
              uid: "a@example.test",
              recurrence_id: "",
              title: "Open house",
              description: null,
              location: null,
              start_time: "2030-01-02T10:00:00.000Z",
              end_time: "2030-01-02T11:00:00.000Z",
              is_all_day: false,
            },
          ],
        },
      },
    ]);
  });

  it("refuses a second refresh within 5 minutes and says when it can run again", async () => {
    const { client, calls } = fakeClient({
      "calendar_feeds.select": [{ data: feedRow({ last_attempt_at: "2030-01-01T11:57:30.000Z" }), error: null }],
    });
    const fetchText = fetcher({ ok: true, text: CALENDAR });
    const result = await refreshFeed(client, FEED, "America/Chicago", { now: () => NOW, fetchText });
    expect(result).toEqual({ status: "error", formError: FEED_COPY.tooSoon(3) });
    expect(fetchText).not.toHaveBeenCalled();
    expect(calls).toEqual(["calendar_feeds.select"]);
  });

  it("records the error key when the fetch fails, and keeps the URL out of the result", async () => {
    const { client, rpcs } = fakeClient({
      "calendar_feeds.select": [{ data: feedRow(), error: null }],
      "calendar_feed_sources.select": [{ data: { url: URL_SECRET }, error: null }],
      "rpc.record_calendar_feed_error": [{ data: null, error: null }],
    });
    const result = await refreshFeed(client, FEED, "America/Chicago", {
      now: () => NOW,
      fetchText: fetcher({ ok: false, error: "blocked_address" }),
    });
    expect(result).toEqual({ status: "error", formError: FEED_COPY.errors.blocked_address });
    expect(rpcs).toEqual([{ name: "record_calendar_feed_error", args: { p_feed_id: FEED, p_error: "blocked_address" } }]);
    expect(JSON.stringify(result)).not.toContain("secret-token");
  });

  it("records not_a_calendar when the body is not a calendar", async () => {
    const { client, rpcs } = fakeClient({
      "calendar_feeds.select": [{ data: feedRow(), error: null }],
      "calendar_feed_sources.select": [{ data: { url: URL_SECRET }, error: null }],
      "rpc.record_calendar_feed_error": [{ data: null, error: null }],
    });
    const result = await refreshFeed(client, FEED, "America/Chicago", {
      now: () => NOW,
      fetchText: fetcher({ ok: true, text: "<html>Sign in</html>" }),
    });
    expect(result).toEqual({ status: "error", formError: FEED_COPY.errors.not_a_calendar });
    expect(rpcs[0].args.p_error).toBe("not_a_calendar");
  });

  it("records timeout when the calendar takes too much work to read", { timeout: 5_000 }, async () => {
    const { client, rpcs } = fakeClient({
      "calendar_feeds.select": [{ data: feedRow(), error: null }],
      "calendar_feed_sources.select": [{ data: { url: URL_SECRET }, error: null }],
      "rpc.record_calendar_feed_error": [{ data: null, error: null }],
    });
    const never = CALENDAR.replace("SUMMARY:", "RRULE:FREQ=DAILY;BYMONTH=2;BYMONTHDAY=30\r\nSUMMARY:");
    const result = await refreshFeed(client, FEED, "UTC", { now: () => NOW, fetchText: fetcher({ ok: true, text: never }) });
    expect(result).toEqual({ status: "error", formError: FEED_COPY.errors.timeout });
    expect(rpcs).toEqual([{ name: "record_calendar_feed_error", args: { p_feed_id: FEED, p_error: "timeout" } }]);
  });

  it("does not refresh another adult's feed", async () => {
    const { client, calls } = fakeClient({ "calendar_feeds.select": [{ data: feedRow({ created_by: OTHER }), error: null }] });
    const fetchText = fetcher({ ok: true, text: CALENDAR });
    expect(await refreshFeed(client, FEED, "America/Chicago", { now: () => NOW, fetchText })).toEqual({
      status: "error",
      formError: FEED_COPY.notYours,
    });
    expect(fetchText).not.toHaveBeenCalled();
    expect(calls).toEqual(["calendar_feeds.select"]);
  });

  it("says not found for a feed or source it cannot read", async () => {
    const none = fakeClient({ "calendar_feeds.select": [{ data: null, error: null }] });
    expect(await refreshFeed(none.client, FEED, "UTC", { now: () => NOW })).toEqual({
      status: "error",
      formError: FEED_COPY.notFound,
    });
    const noSource = fakeClient({
      "calendar_feeds.select": [{ data: feedRow(), error: null }],
      "calendar_feed_sources.select": [{ data: null, error: null }],
    });
    expect(await refreshFeed(noSource.client, FEED, "UTC", { now: () => NOW })).toEqual({
      status: "error",
      formError: FEED_COPY.notFound,
    });
  });

  it("needs a signed-in user", async () => {
    const { client } = fakeClient({}, null);
    expect(await refreshFeed(client, FEED, "UTC")).toEqual({ status: "error", formError: FEED_COPY.notSignedIn });
  });

  it("maps a refused store to plain copy, never the database text", async () => {
    const { client } = fakeClient({
      "calendar_feeds.select": [{ data: feedRow(), error: null }],
      "calendar_feed_sources.select": [{ data: { url: URL_SECRET }, error: null }],
      "rpc.refresh_calendar_feed": [{ data: null, error: { code: "P0001", message: "invalid_event" } }],
    });
    const result = await refreshFeed(client, FEED, "UTC", { now: () => NOW, fetchText: fetcher({ ok: true, text: CALENDAR }) });
    expect(result).toEqual({ status: "error", formError: FEED_COPY.refreshFailed });
  });
});

describe("addFeed", () => {
  const input = { name: "Example School", url: URL_SECRET };
  const noneYet = { data: [], error: null };
  const mine = (url: string, name: string) => ({ data: [{ url, calendar_feeds: { name } }], error: null });

  /** The calls for adding a feed and reading it back for its first refresh, plus how that ends. */
  const firstRefresh = (end: Record<string, Result[]>) => ({
    ...inFamily,
    "calendar_feeds.insert": [{ data: { id: FEED }, error: null }],
    "calendar_feed_sources.insert": [{ data: null, error: null }],
    "calendar_feeds.select": [{ data: feedRow(), error: null }],
    "calendar_feed_sources.select": [noneYet, { data: { url: URL_SECRET }, error: null }],
    ...end,
  });

  it("adds the feed and its source, then refreshes it once", async () => {
    const { client, payloads, rpcs } = fakeClient({
      ...inFamily,
      "calendar_feeds.insert": [{ data: { id: FEED }, error: null }],
      "calendar_feed_sources.insert": [{ data: null, error: null }],
      "calendar_feeds.select": [{ data: feedRow(), error: null }],
      "calendar_feed_sources.select": [noneYet, { data: { url: URL_SECRET }, error: null }],
      "rpc.refresh_calendar_feed": [{ data: 1, error: null }],
    });
    const result = await addFeed(client, input, "UTC", { now: () => NOW, fetchText: fetcher({ ok: true, text: CALENDAR }) });
    expect(result).toEqual({ status: "ok", id: FEED, changed: 1 });
    expect(payloads.map((p) => p.key)).toEqual(["calendar_feeds.insert", "calendar_feed_sources.insert"]);
    expect(payloads[0].payload).toEqual({ family_id: FAMILY, created_by: ME, name: "Example School" });
    expect(payloads[1].payload).toEqual({ feed_id: FEED, family_id: FAMILY, created_by: ME, url: URL_SECRET });
    expect(rpcs.map((r) => r.name)).toEqual(["refresh_calendar_feed"]);
  });

  it("keeps the new feed when its first refresh fails (the error shows on the feed)", async () => {
    const { client, calls } = fakeClient(firstRefresh({ "rpc.record_calendar_feed_error": [{ data: null, error: null }] }));
    const result = await addFeed(client, input, "UTC", {
      now: () => NOW,
      fetchText: fetcher({ ok: false, error: "unreachable" }),
    });
    expect(result).toEqual({ status: "unread", id: FEED, reason: FEED_COPY.errors.unreachable });
    expect(calls).not.toContain("calendar_feeds.delete");
    expect(JSON.stringify(result)).not.toContain("secret-token");
  });

  it("says unread when the first refresh finds no calendar at the link", async () => {
    const { client } = fakeClient(firstRefresh({ "rpc.record_calendar_feed_error": [{ data: null, error: null }] }));
    const result = await addFeed(client, input, "UTC", {
      now: () => NOW,
      fetchText: fetcher({ ok: true, text: "<html>Sign in</html>" }),
    });
    expect(result).toEqual({ status: "unread", id: FEED, reason: FEED_COPY.errors.not_a_calendar });
  });

  it("says unread, without the database text, when the first store is refused", async () => {
    const { client } = fakeClient(
      firstRefresh({ "rpc.refresh_calendar_feed": [{ data: null, error: { code: "P0001", message: "invalid_event" } }] }),
    );
    const result = await addFeed(client, input, "UTC", { now: () => NOW, fetchText: fetcher({ ok: true, text: CALENDAR }) });
    expect(result).toEqual({ status: "unread", id: FEED, reason: FEED_COPY.refreshFailed });
    expect(JSON.stringify(result)).not.toContain("invalid_event");
  });

  it("reports 0 changed for a calendar that has no events", async () => {
    const { client } = fakeClient(firstRefresh({ "rpc.refresh_calendar_feed": [{ data: 0, error: null }] }));
    const empty = ["BEGIN:VCALENDAR", "VERSION:2.0", "END:VCALENDAR"].join("\r\n");
    const result = await addFeed(client, input, "UTC", { now: () => NOW, fetchText: fetcher({ ok: true, text: empty }) });
    expect(result).toEqual({ status: "ok", id: FEED, changed: 0 });
  });

  it("deletes the feed again when its source cannot be stored", async () => {
    const { client, calls } = fakeClient({
      ...inFamily,
      "calendar_feed_sources.select": [noneYet],
      "calendar_feeds.insert": [{ data: { id: FEED }, error: null }],
      "calendar_feed_sources.insert": [{ data: null, error: { code: "23514", message: `bad ${URL_SECRET}` } }],
      "calendar_feeds.delete": [{ data: null, error: null }],
    });
    const result = await addFeed(client, input, "UTC", { now: () => NOW });
    expect(result).toEqual({ status: "error", formError: FEED_COPY.addFailed });
    expect(calls).toContain("calendar_feeds.delete");
    expect(JSON.stringify(result)).not.toContain("secret-token");
  });

  it("says when the family already has 10 feeds", async () => {
    const { client } = fakeClient({
      ...inFamily,
      "calendar_feed_sources.select": [noneYet],
      "calendar_feeds.insert": [{ data: null, error: { code: "P0001", message: "too_many_feeds" } }],
    });
    expect(await addFeed(client, input, "UTC")).toEqual({ status: "error", formError: FEED_COPY.tooManyFeeds });
  });

  it("refuses a link the caller already added, under any name, before any insert or fetch", async () => {
    const { client, calls, payloads } = fakeClient({
      ...inFamily,
      "calendar_feed_sources.select": [mine(URL_SECRET, "Example School")],
    });
    const fetchText = fetcher({ ok: true, text: CALENDAR });
    const again = { name: "School copy", url: `${URL_SECRET}#copy` };
    const result = await addFeed(client, again, "UTC", { now: () => NOW, fetchText });
    expect(result).toEqual({ status: "error", formError: FEED_COPY.alreadyAdded("Example School") });
    expect(payloads).toEqual([]);
    expect(calls).toEqual(["family_members.select", "calendar_feed_sources.select"]);
    expect(fetchText).not.toHaveBeenCalled();
    expect(JSON.stringify(result)).not.toContain("secret-token");
  });

  it("adds a link that differs from the ones the caller has", async () => {
    const { client, payloads } = fakeClient({
      ...inFamily,
      "calendar_feed_sources.select": [
        mine("https://club.example.test/other.ics", "Club"),
        { data: { url: URL_SECRET }, error: null },
      ],
      "calendar_feeds.insert": [{ data: { id: FEED }, error: null }],
      "calendar_feed_sources.insert": [{ data: null, error: null }],
      "calendar_feeds.select": [{ data: feedRow(), error: null }],
      "rpc.refresh_calendar_feed": [{ data: 1, error: null }],
    });
    const result = await addFeed(client, input, "UTC", { now: () => NOW, fetchText: fetcher({ ok: true, text: CALENDAR }) });
    expect(result).toEqual({ status: "ok", id: FEED, changed: 1 });
    expect(payloads.map((p) => p.key)).toEqual(["calendar_feeds.insert", "calendar_feed_sources.insert"]);
  });

  it("adds nothing when the caller's links cannot be read, and hides the database text", async () => {
    const { client, payloads } = fakeClient({
      ...inFamily,
      "calendar_feed_sources.select": [{ data: null, error: { code: "57014", message: `bad ${URL_SECRET}` } }],
    });
    const result = await addFeed(client, input, "UTC");
    expect(result).toEqual({ status: "error", formError: FEED_COPY.addFailed });
    expect(payloads).toEqual([]);
  });
});

describe("renameFeed and removeFeed", () => {
  it("renames the caller's feed", async () => {
    const { client, payloads } = fakeClient({ "calendar_feeds.update": [{ data: [{ id: FEED }], error: null }] });
    expect(await renameFeed(client, FEED, "Club")).toEqual({ status: "ok", id: FEED, changed: 0 });
    expect(payloads[0].payload).toEqual({ name: "Club" });
  });

  it("says not yours when RLS changed no row", async () => {
    const rename = fakeClient({ "calendar_feeds.update": [{ data: [], error: null }] });
    expect(await renameFeed(rename.client, FEED, "Club")).toEqual({ status: "error", formError: FEED_COPY.notYours });
    const remove = fakeClient({ "calendar_feeds.delete": [{ data: [], error: null }] });
    expect(await removeFeed(remove.client, FEED)).toEqual({ status: "error", formError: FEED_COPY.notYours });
  });

  it("removes the caller's feed", async () => {
    const { client } = fakeClient({ "calendar_feeds.delete": [{ data: [{ id: FEED }], error: null }] });
    expect(await removeFeed(client, FEED)).toEqual({ status: "ok", id: FEED, changed: 0 });
  });
});

describe("refreshStaleFeeds", () => {
  it("refreshes at most 3 of the caller's stale feeds, one at a time, and adds up the changes", async () => {
    const ids = ["a", "b", "c"].map((c) => `${c.repeat(8)}-1111-4111-8111-111111111111`);
    const { client, rpcs } = fakeClient({
      "calendar_feeds.select": [
        { data: ids.map((id) => ({ id })), error: null },
        ...ids.map((id) => ({ data: feedRow({ id }), error: null })),
      ],
      "calendar_feed_sources.select": ids.map(() => ({ data: { url: URL_SECRET }, error: null })),
      "rpc.refresh_calendar_feed": [
        { data: 2, error: null },
        { data: 0, error: null },
        { data: 1, error: null },
      ],
    });
    const result = await refreshStaleFeeds(client, "UTC", { now: () => NOW, fetchText: fetcher({ ok: true, text: CALENDAR }) });
    expect(result).toEqual({ refreshed: 3, changed: 3 });
    expect(rpcs.map((r) => r.args.p_feed_id)).toEqual(ids);
  });

  it("does nothing without a user", async () => {
    const { client } = fakeClient({}, null);
    expect(await refreshStaleFeeds(client, "UTC")).toEqual({ refreshed: 0, changed: 0 });
  });
});
