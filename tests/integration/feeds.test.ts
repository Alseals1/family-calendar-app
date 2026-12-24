import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { FEED_COPY } from "@/lib/copy";
import { setImportedEventAssignments } from "@/lib/events/mutations";
import { addFeed, refreshFeed } from "@/lib/feeds/mutations";
import { safeFetchText } from "@/lib/feeds/safe-fetch";
import { cleanup, createFamilies, createUser, type Families, type TestUser } from "./helpers/fixtures";
import { runLocalSql } from "./helpers/local-sql";

// Calendar subscriptions end to end against the local stack (T23, #78; D-26, D-31, D-32, D-34).
// A subscribes F1 to a made-up school feed served by a node:http server on 127.0.0.1; B is the
// other adult of F1; C is in F2. The fetcher is opened for exactly that test origin, the same
// switch CALENDAR_FEED_TEST_ORIGIN gives the app on a local site URL. Made-up data only.

let a: TestUser;
let b: TestUser;
let c: TestUser;
let families: Families;
let server: Server;
let origin = "";
let body = "";
let feedId = "";

const day = (offset: number) => {
  const d = new Date(Date.now() + offset * 86_400_000);
  return d.toISOString().slice(0, 10).replaceAll("-", "");
};

function feed(events: { uid: string; title: string; offset: number; rrule?: string }[]): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Example School//Integration//EN"];
  for (const e of events) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${e.uid}`,
      `DTSTART:${day(e.offset)}T150000Z`,
      `DTEND:${day(e.offset)}T160000Z`,
      `SUMMARY:${e.title}`,
      ...(e.rrule ? [`RRULE:${e.rrule}`] : []),
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR", "");
  return lines.join("\r\n");
}

const viaTestOrigin = { fetchText: (url: string) => safeFetchText(url, { testOrigin: origin }) };

/** The 5-minute rule (D-31) is tested in the unit tests; here each refresh starts fresh. */
function allowRefresh(id: string) {
  runLocalSql(`update public.calendar_feeds set last_attempt_at = now() - interval '10 minutes' where id = '${id}';`);
}

async function importedRows(user: TestUser) {
  const { data, error } = await user.client
    .from("events")
    .select("id, title, external_uid, external_recurrence_id, visibility, event_assignments(family_member_id)")
    .eq("feed_id", feedId)
    .order("start_time");
  if (error) throw error;
  return data;
}

beforeAll(async () => {
  [a, b, c] = await Promise.all([createUser("feeds-a"), createUser("feeds-b"), createUser("feeds-c")]);
  families = createFamilies({ a: a.id, b: b.id, c: c.id });
  server = createServer((req, res) => {
    if (req.url !== "/school/secret-token/feed.ics") {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { "content-type": "text/calendar" }).end(body);
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve) => server.close(() => resolve()));
  cleanup({ families: [families.f1, families.f2], users: [a.id, b.id, c.id] });
});

describe("calendar subscriptions", () => {
  it("adds a feed and brings its events in, for both adults", async () => {
    body = feed([
      { uid: "open-house@example.test", title: "Open house", offset: 3 },
      { uid: "practice@example.test", title: "Practice", offset: 1, rrule: "FREQ=WEEKLY;COUNT=3" },
    ]);
    const result = await addFeed(
      a.client,
      { name: "Example School", url: `${origin}/school/secret-token/feed.ics` },
      "UTC",
      viaTestOrigin,
    );
    expect(result).toMatchObject({ status: "ok", changed: 4 });
    feedId = result.status === "ok" ? result.id : "";

    const mine = await importedRows(a);
    expect(mine).toHaveLength(4);
    expect(new Set(mine.map((r) => r.visibility))).toEqual(new Set(["family"]));
    expect(await importedRows(b)).toHaveLength(4);
    expect(await importedRows(c)).toHaveLength(0);
  });

  it("shows the feed to the other adult, but never its URL", async () => {
    const feeds = await b.client.from("calendar_feeds").select("name, last_refreshed_at, last_error").eq("id", feedId);
    expect(feeds.data).toEqual([expect.objectContaining({ name: "Example School", last_error: null })]);
    expect(feeds.data?.[0].last_refreshed_at).not.toBeNull();
    const sources = await b.client.from("calendar_feed_sources").select("url");
    expect(sources.error).toBeNull();
    expect(sources.data).toEqual([]);
    const own = await a.client.from("calendar_feed_sources").select("url").eq("feed_id", feedId);
    expect(own.data).toEqual([{ url: `${origin}/school/secret-token/feed.ics` }]);
  });

  it("refuses the same link from the same adult under another name, and adds nothing", async () => {
    const count = async (table: "calendar_feeds" | "calendar_feed_sources") => {
      const { count: rows, error } = await a.client.from(table).select("*", { count: "exact", head: true });
      if (error) throw error;
      return rows;
    };
    const before = [await count("calendar_feeds"), await count("calendar_feed_sources")];
    const result = await addFeed(
      a.client,
      { name: "School copy", url: `${origin}/school/secret-token/feed.ics` },
      "UTC",
      viaTestOrigin,
    );
    expect(result).toEqual({ status: "error", formError: FEED_COPY.alreadyAdded("Example School") });
    expect([await count("calendar_feeds"), await count("calendar_feed_sources")]).toEqual(before);
    expect(await importedRows(a)).toHaveLength(4);
  });

  it("lets the other adult add the same link, and says nothing about the first one (D-32)", async () => {
    const result = await addFeed(
      b.client,
      { name: "School too", url: `${origin}/school/secret-token/feed.ics` },
      "UTC",
      viaTestOrigin,
    );
    expect(result).toEqual({ status: "ok", id: expect.any(String), changed: 4 });
    const id = result.status === "ok" ? result.id : "";
    const removed = await b.client.from("calendar_feeds").delete().eq("id", id).select("id");
    expect(removed.data).toEqual([{ id }]);
  });

  it("refreshing the same content changes nothing", async () => {
    const before = (await importedRows(a)).map((r) => r.id);
    allowRefresh(feedId);
    expect(await refreshFeed(a.client, feedId, "UTC", viaTestOrigin)).toEqual({ status: "ok", id: feedId, changed: 0 });
    expect((await importedRows(a)).map((r) => r.id)).toEqual(before);
  });

  it("the other adult assigns a child, and the assignment covers every date of the event", async () => {
    const practice = (await importedRows(b)).find((r) => r.external_uid === "practice@example.test");
    expect(await setImportedEventAssignments(b.client, practice!.id, [families.k1])).toEqual({
      status: "ok",
      id: practice!.id,
    });
    const dates = (await importedRows(a)).filter((r) => r.external_uid === "practice@example.test");
    expect(dates.map((r) => r.event_assignments.map((x) => x.family_member_id))).toEqual([
      [families.k1],
      [families.k1],
      [families.k1],
    ]);
  });

  it("a refresh updates a changed title, adds new dates, deletes what left, and keeps assignments", async () => {
    const before = await importedRows(a);
    body = feed([{ uid: "practice@example.test", title: "Practice (gym B)", offset: 1, rrule: "FREQ=WEEKLY;COUNT=4" }]);
    allowRefresh(feedId);
    const result = await refreshFeed(a.client, feedId, "UTC", viaTestOrigin);
    expect(result).toEqual({ status: "ok", id: feedId, changed: 5 });
    const after = await importedRows(a);
    expect(after.map((r) => r.title)).toEqual(Array(4).fill("Practice (gym B)"));
    const kept = before.filter((r) => r.external_uid === "practice@example.test").map((r) => r.id);
    expect(after.slice(0, 3).map((r) => r.id)).toEqual(kept);
    expect(after.every((r) => r.event_assignments.some((x) => x.family_member_id === families.k1))).toBe(true);
  });

  it("imported rows stay read-only for both adults", async () => {
    const [row] = await importedRows(b);
    const update = await b.client.from("events").update({ title: "Changed" }).eq("id", row.id).select("id");
    expect(update.data).toEqual([]);
    const remove = await a.client.from("events").delete().eq("id", row.id).select("id");
    expect(remove.data).toEqual([]);
  });

  it("only the subscriber refreshes", async () => {
    allowRefresh(feedId);
    expect(await refreshFeed(b.client, feedId, "UTC", viaTestOrigin)).toEqual({
      status: "error",
      formError: FEED_COPY.notYours,
    });
  });

  it("without the test origin, the local URL is refused and the error is recorded", async () => {
    allowRefresh(feedId);
    const result = await refreshFeed(a.client, feedId, "UTC");
    expect(result.status).toBe("error");
    expect(JSON.stringify(result)).not.toContain("secret-token");
    const { data } = await b.client.from("calendar_feeds").select("last_error").eq("id", feedId).single();
    expect(data?.last_error).toBe("invalid_url");
    expect(await importedRows(a)).toHaveLength(4);
    expect(await safeFetchText("http://127.0.0.1/school/secret-token/feed.ics")).toEqual({
      ok: false,
      error: "blocked_address",
    });
  });

  it("removing the feed deletes its events", async () => {
    const { data } = await a.client.from("calendar_feeds").delete().eq("id", feedId).select("id");
    expect(data).toEqual([{ id: feedId }]);
    expect(await importedRows(b)).toHaveLength(0);
  });

  it("accepts the link again once the feed has been removed", async () => {
    const result = await addFeed(
      a.client,
      { name: "Example School", url: `${origin}/school/secret-token/feed.ics` },
      "UTC",
      viaTestOrigin,
    );
    expect(result).toMatchObject({ status: "ok" });
    const id = result.status === "ok" ? result.id : "";
    const removed = await a.client.from("calendar_feeds").delete().eq("id", id).select("id");
    expect(removed.data).toEqual([{ id }]);
  });

  it("keeps a feed whose first refresh fails, and says why", async () => {
    const result = await addFeed(
      a.client,
      { name: "Missing file", url: `${origin}/school/secret-token/missing.ics` },
      "UTC",
      viaTestOrigin,
    );
    expect(result).toMatchObject({ status: "unread", reason: FEED_COPY.errors.http_error });
    expect(JSON.stringify(result)).not.toContain("secret-token");
    const id = result.status === "unread" ? result.id : "";
    const { data } = await a.client.from("calendar_feeds").select("last_error, last_refreshed_at").eq("id", id);
    expect(data).toEqual([{ last_error: "http_error", last_refreshed_at: null }]);
    await a.client.from("calendar_feeds").delete().eq("id", id);
  });
});
