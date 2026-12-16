import { describe, expect, it } from "vitest";
import { EVENT_COPY, FEED_COPY, REPEAT_COPY } from "@/lib/copy";
import {
  createEvent,
  deleteEvent,
  deleteOccurrence,
  editOccurrence,
  setImportedEventAssignments,
  updateEvent,
} from "./mutations";
import type { EventInput } from "./schema";

// Unit tests for the error handling and the creator rules, with a scripted fake client.
// The full flow against row level security is tests/integration/events.test.ts.

type Result = { data?: unknown; error?: { code?: string; message?: string } | null };
type Call = { table: string; op: string };

const ME = "user-me";
const OTHER = "user-other";
const FAMILY = "family-1";
const EVENT_ID = "11111111-1111-4111-8111-111111111111";
const KID = "22222222-2222-4222-8222-222222222222";
const RAW = "duplicate key value violates unique constraint secret_name";

function fakeClient(script: Record<string, Result[]>, user: { id: string } | null = { id: ME }) {
  const calls: Call[] = [];
  const payloads: { table: string; op: string; payload: unknown }[] = [];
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
      const builder = {
        insert: (payload: unknown) => ((op = "insert"), payloads.push({ table, op, payload }), builder),
        update: (payload: unknown) => ((op = "update"), payloads.push({ table, op, payload }), builder),
        delete: () => ((op = "delete"), builder),
        select: () => builder,
        eq: () => builder,
        is: () => builder,
        in: () => builder,
        limit: () => builder,
        single: () => builder,
        maybeSingle: () => builder,
        then(resolve: (value: Result) => unknown) {
          calls.push({ table, op });
          const next = queues[`${table}.${op}`]?.shift();
          if (!next) throw new Error(`Unscripted call: ${table}.${op}`);
          return resolve(next);
        },
      };
      return builder;
    },
  };
  return { client: client as never, calls, payloads, rpcs };
}

function input(over: Partial<EventInput> = {}): EventInput {
  return {
    title: "Swim",
    description: null,
    location: null,
    isAllDay: false,
    startTime: "2026-12-01T15:00:00.000Z",
    endTime: "2026-12-01T16:00:00.000Z",
    visibility: "family",
    assignedMemberIds: [],
    repeatRule: "none",
    repeatUntil: null,
    timeZone: null,
    ...over,
  };
}

const inFamily = { "family_members.select": [{ data: [{ family_id: FAMILY }], error: null }] };

function storedEvent(over: Record<string, unknown> = {}) {
  return {
    id: EVENT_ID,
    family_id: FAMILY,
    created_by: OTHER,
    title: "Swim",
    description: null,
    location: null,
    start_time: "2026-12-01T15:00:00+00:00",
    end_time: "2026-12-01T16:00:00+00:00",
    is_all_day: false,
    visibility: "family",
    calendar_type: "family",
    event_assignments: [],
    ...over,
  };
}

describe("every mutation", () => {
  it("asks the person to log in again when there is no user", async () => {
    const { client } = fakeClient({}, null);
    const expected = { status: "error", formError: EVENT_COPY.notSignedIn };
    expect(await createEvent(client, input())).toEqual(expected);
    expect(await updateEvent(client, EVENT_ID, input())).toEqual(expected);
    expect(await deleteEvent(client, EVENT_ID)).toEqual(expected);
  });

  it("asks the person to set up a family when they have none", async () => {
    const { client } = fakeClient({ "family_members.select": [{ data: [], error: null }] });
    expect(await createEvent(client, input())).toEqual({ status: "error", formError: EVENT_COPY.noFamily });
  });
});

describe("createEvent", () => {
  it("never returns the database's error text", async () => {
    const { client } = fakeClient({
      ...inFamily,
      "events.insert": [{ data: null, error: { code: "42501", message: RAW } }],
    });
    const result = await createEvent(client, input());
    expect(result).toEqual({ status: "error", formError: EVENT_COPY.saveFailed });
    expect(JSON.stringify(result)).not.toContain("secret_name");
  });

  it("deletes the event again when the assignments fail, and maps a foreign key error", async () => {
    const { client, calls } = fakeClient({
      ...inFamily,
      "events.insert": [{ data: { id: EVENT_ID }, error: null }],
      "event_assignments.insert": [{ data: null, error: { code: "23503", message: RAW } }],
      "events.delete": [{ data: null, error: null }],
    });
    const result = await createEvent(client, input({ assignedMemberIds: [KID] }));
    expect(result).toEqual({ status: "error", fieldErrors: { assignedMemberIds: EVENT_COPY.invalidMember } });
    expect(calls).toContainEqual({ table: "events", op: "delete" });
  });
});

describe("updateEvent", () => {
  it("says the event is gone when it cannot be read", async () => {
    const { client } = fakeClient({ ...inFamily, "events.select": [{ data: null, error: null }] });
    expect(await updateEvent(client, EVENT_ID, input())).toEqual({ status: "error", formError: EVENT_COPY.notFound });
  });

  it("refuses to edit another adult's shared event and writes nothing", async () => {
    const { client, calls } = fakeClient({
      ...inFamily,
      "events.select": [{ data: storedEvent({ visibility: "shared", calendar_type: "personal" }), error: null }],
    });
    expect(await updateEvent(client, EVENT_ID, input({ visibility: "shared" }))).toEqual({
      status: "error",
      formError: EVENT_COPY.forbidden,
    });
    expect(calls.map((c) => c.op)).not.toContain("update");
  });

  it("does not let a non-creator change the visibility of a family event, and writes nothing", async () => {
    const { client, calls } = fakeClient({
      ...inFamily,
      "events.select": [{ data: storedEvent(), error: null }],
    });
    expect(await updateEvent(client, EVENT_ID, input({ visibility: "private" }))).toEqual({
      status: "error",
      fieldErrors: { visibility: EVENT_COPY.visibilityLocked },
    });
    expect(calls.map((c) => c.op)).not.toContain("update");
  });

  it("lets the creator change the visibility", async () => {
    const { client } = fakeClient({
      ...inFamily,
      "events.select": [{ data: storedEvent({ created_by: ME }), error: null }],
      "events.update": [{ data: [{ id: EVENT_ID }], error: null }],
    });
    expect(await updateEvent(client, EVENT_ID, input({ visibility: "private" }))).toEqual({ status: "ok", id: EVENT_ID });
  });

  it("reports forbidden when the update changes no row", async () => {
    const { client } = fakeClient({
      ...inFamily,
      "events.select": [{ data: storedEvent({ created_by: ME }), error: null }],
      "events.update": [{ data: [], error: null }],
    });
    expect(await updateEvent(client, EVENT_ID, input())).toEqual({ status: "error", formError: EVENT_COPY.forbidden });
  });

  it("only inserts the added members and deletes the removed ones", async () => {
    const KEEP = "33333333-3333-4333-8333-333333333333";
    const { client, calls } = fakeClient({
      ...inFamily,
      "events.select": [
        {
          data: storedEvent({
            created_by: ME,
            event_assignments: [{ family_member_id: KEEP }, { family_member_id: "gone" }],
          }),
          error: null,
        },
      ],
      "events.update": [{ data: [{ id: EVENT_ID }], error: null }],
      "event_assignments.insert": [{ data: null, error: null }],
      "event_assignments.delete": [{ data: null, error: null }],
    });
    const result = await updateEvent(client, EVENT_ID, input({ assignedMemberIds: [KEEP, KID] }));
    expect(result).toEqual({ status: "ok", id: EVENT_ID });
    expect(calls.filter((c) => c.table === "event_assignments")).toEqual([
      { table: "event_assignments", op: "insert" },
      { table: "event_assignments", op: "delete" },
    ]);
  });

  it("reports a failed assignment write without the database's text", async () => {
    const { client } = fakeClient({
      ...inFamily,
      "events.select": [{ data: storedEvent({ created_by: ME }), error: null }],
      "events.update": [{ data: [{ id: EVENT_ID }], error: null }],
      "event_assignments.insert": [{ data: null, error: { code: "XX000", message: RAW } }],
    });
    const result = await updateEvent(client, EVENT_ID, input({ assignedMemberIds: [KID] }));
    expect(result).toEqual({ status: "error", formError: EVENT_COPY.assignmentsFailed });
  });
});

describe("deleteEvent", () => {
  it("deletes and returns the id", async () => {
    const { client } = fakeClient({ ...inFamily, "events.delete": [{ data: [{ id: EVENT_ID }], error: null }] });
    expect(await deleteEvent(client, EVENT_ID)).toEqual({ status: "ok", id: EVENT_ID });
  });

  it("says not found when no row was deleted", async () => {
    const { client } = fakeClient({
      ...inFamily,
      "events.delete": [{ data: [], error: null }],
      "events.select": [{ data: null, error: null }],
    });
    expect(await deleteEvent(client, EVENT_ID)).toEqual({ status: "error", formError: EVENT_COPY.notFound });
  });

  it("never returns the database's error text", async () => {
    const { client } = fakeClient({
      ...inFamily,
      "events.delete": [{ data: null, error: { code: "XX000", message: RAW } }],
    });
    expect(await deleteEvent(client, EVENT_ID)).toEqual({ status: "error", formError: EVENT_COPY.deleteFailed });
  });
});

const TARGET = { eventId: EVENT_ID, occurrenceDate: "2026-12-08", scope: "this" as const };

function weeklyInput(over: Partial<EventInput> = {}): EventInput {
  return input({ repeatRule: "weekly", repeatUntil: "2027-03-01", timeZone: "America/New_York", ...over });
}

describe("series rows through the single-event paths (T21)", () => {
  it("createEvent writes the repeat columns of a new series", async () => {
    const { client, payloads } = fakeClient({ ...inFamily, "events.insert": [{ data: { id: EVENT_ID }, error: null }] });
    expect(await createEvent(client, weeklyInput())).toEqual({ status: "ok", id: EVENT_ID });
    expect(payloads[0].payload).toMatchObject({
      repeat_rule: "weekly",
      repeat_until: "2027-03-01",
      repeat_time_zone: "America/New_York",
    });
  });

  it("createEvent writes no repeat columns for a single event", async () => {
    const { client, payloads } = fakeClient({ ...inFamily, "events.insert": [{ data: { id: EVENT_ID }, error: null }] });
    await createEvent(client, input());
    expect(payloads[0].payload).toMatchObject({ repeat_rule: null, repeat_until: null, repeat_time_zone: null });
  });

  it("updateEvent refuses a series master or occurrence and writes nothing", async () => {
    for (const row of [
      storedEvent({ created_by: ME, repeat_rule: "weekly", repeat_time_zone: "UTC" }),
      storedEvent({ created_by: ME, series_id: "33333333-3333-4333-8333-333333333333", occurrence_date: "2026-12-08" }),
    ]) {
      const { client, calls } = fakeClient({ ...inFamily, "events.select": [{ data: row, error: null }] });
      expect(await updateEvent(client, EVENT_ID, input())).toEqual({ status: "error", formError: EVENT_COPY.seriesNeedsScope });
      expect(calls.filter((c) => c.op !== "select")).toEqual([]);
    }
  });

  it("updateEvent turns a single event into a series (spec criterion 11)", async () => {
    const { client, payloads } = fakeClient({
      ...inFamily,
      "events.select": [{ data: storedEvent({ created_by: ME }), error: null }],
      "events.update": [{ data: [{ id: EVENT_ID }], error: null }],
    });
    expect(await updateEvent(client, EVENT_ID, weeklyInput())).toEqual({ status: "ok", id: EVENT_ID });
    expect(payloads[0].payload).toMatchObject({ repeat_rule: "weekly", repeat_time_zone: "America/New_York" });
  });

  it("deleteEvent says a series needs a scope when nothing single was deleted", async () => {
    const { client } = fakeClient({
      ...inFamily,
      "events.delete": [{ data: [], error: null }],
      "events.select": [{ data: storedEvent({ repeat_rule: "weekly", repeat_time_zone: "UTC" }), error: null }],
    });
    expect(await deleteEvent(client, EVENT_ID)).toEqual({ status: "error", formError: EVENT_COPY.seriesNeedsScope });
  });
});

describe("editOccurrence", () => {
  it("sends one occurrence's fields with no repeat arguments for \"this\"", async () => {
    const { client, rpcs } = fakeClient({ ...inFamily, "rpc.edit_event_occurrence": [{ data: EVENT_ID, error: null }] });
    expect(await editOccurrence(client, TARGET, weeklyInput({ assignedMemberIds: [KID] }))).toEqual({ status: "ok", id: EVENT_ID });
    expect(rpcs[0]).toEqual({
      name: "edit_event_occurrence",
      args: {
        p_event_id: EVENT_ID,
        p_occurrence_date: "2026-12-08",
        p_scope: "this",
        p_title: "Swim",
        p_description: null,
        p_location: null,
        p_start: "2026-12-01T15:00:00.000Z",
        p_end: "2026-12-01T16:00:00.000Z",
        p_is_all_day: false,
        p_visibility: "family",
        p_repeat_rule: null,
        p_repeat_until: null,
        p_repeat_time_zone: null,
        p_member_ids: [KID],
      },
    });
  });

  it("sends the new rule for \"following\" and \"all\", and null when it no longer repeats", async () => {
    const { client, rpcs } = fakeClient({
      ...inFamily,
      "rpc.edit_event_occurrence": [
        { data: EVENT_ID, error: null },
        { data: EVENT_ID, error: null },
      ],
    });
    await editOccurrence(client, { ...TARGET, scope: "following" }, weeklyInput());
    await editOccurrence(client, { ...TARGET, scope: "all" }, input({ repeatRule: "none" }));
    expect(rpcs[0].args).toMatchObject({ p_scope: "following", p_repeat_rule: "weekly", p_repeat_until: "2027-03-01", p_repeat_time_zone: null });
    expect(rpcs[1].args).toMatchObject({ p_scope: "all", p_repeat_rule: null, p_repeat_until: null, p_repeat_time_zone: null });
  });

  it.each(["following", "all"] as const)(
    "never sends the viewer's zone for %s: the series keeps the zone it was created in (review F3, criterion 4)",
    async (scope) => {
      const { client, rpcs } = fakeClient({ ...inFamily, "rpc.edit_event_occurrence": [{ data: EVENT_ID, error: null }] });
      await editOccurrence(client, { ...TARGET, scope }, weeklyInput({ timeZone: "Pacific/Auckland" }));
      expect(rpcs[0].args).toMatchObject({ p_scope: scope, p_repeat_rule: "weekly", p_repeat_time_zone: null });
    },
  );

  it.each([
    ["event_not_found", { formError: EVENT_COPY.notFound }],
    ["forbidden", { formError: EVENT_COPY.forbidden }],
    ["not_an_occurrence", { formError: REPEAT_COPY.notAnOccurrence }],
    ["series_ended", { formError: REPEAT_COPY.seriesEnded }],
    ["occurrence_cancelled", { formError: REPEAT_COPY.occurrenceCancelled }],
    ["scope_this_series_fields", { formError: REPEAT_COPY.scopeThisSeriesFields }],
    ["visibility_creator_only", { fieldErrors: { visibility: EVENT_COPY.visibilityLocked } }],
    ["invalid_member", { fieldErrors: { assignedMemberIds: EVENT_COPY.invalidMember } }],
    ["repeat_until_before_start", { fieldErrors: { repeatUntil: REPEAT_COPY.untilBeforeStart } }],
    ["occurrence_too_long", { fieldErrors: { endTime: REPEAT_COPY.occurrenceTooLong } }],
    ["invalid_time_zone", { formError: REPEAT_COPY.timeZoneInvalid }],
    [RAW, { formError: EVENT_COPY.saveFailed }],
  ])("maps %s to copy, never the database's text", async (key, expected) => {
    const { client } = fakeClient({
      ...inFamily,
      "rpc.edit_event_occurrence": [{ data: null, error: { code: "P0001", message: key } }],
    });
    const result = await editOccurrence(client, TARGET, input());
    expect(result).toEqual({ status: "error", ...expected });
    expect(JSON.stringify(result)).not.toContain("secret_name");
  });

  it("asks the person to log in again when there is no user", async () => {
    const { client } = fakeClient({}, null);
    expect(await editOccurrence(client, TARGET, input())).toEqual({ status: "error", formError: EVENT_COPY.notSignedIn });
  });
});

describe("deleteOccurrence", () => {
  it("calls the RPC with the target and returns the event id", async () => {
    const { client, rpcs } = fakeClient({ ...inFamily, "rpc.delete_event_occurrence": [{ data: null, error: null }] });
    expect(await deleteOccurrence(client, { ...TARGET, scope: "following" })).toEqual({ status: "ok", id: EVENT_ID });
    expect(rpcs[0]).toEqual({
      name: "delete_event_occurrence",
      args: { p_event_id: EVENT_ID, p_occurrence_date: "2026-12-08", p_scope: "following" },
    });
  });

  it("maps refusals to copy and anything else to the delete failure", async () => {
    const { client } = fakeClient({
      ...inFamily,
      "rpc.delete_event_occurrence": [
        { data: null, error: { code: "P0001", message: "forbidden" } },
        { data: null, error: { code: "XX000", message: RAW } },
      ],
    });
    expect(await deleteOccurrence(client, TARGET)).toEqual({ status: "error", formError: EVENT_COPY.forbidden });
    expect(await deleteOccurrence(client, TARGET)).toEqual({ status: "error", formError: EVENT_COPY.deleteFailed });
  });
});

describe("imported events (T23, #78)", () => {
  const imported = () =>
    storedEvent({ created_by: ME, feed_id: "feed-1", calendar_feeds: { name: "Example School" } });

  it("updateEvent refuses an imported row and writes nothing", async () => {
    const { client, calls } = fakeClient({ ...inFamily, "events.select": [{ data: imported(), error: null }] });
    expect(await updateEvent(client, EVENT_ID, input())).toEqual({
      status: "error",
      formError: FEED_COPY.importedReadOnly,
    });
    expect(calls.filter((c) => c.op !== "select")).toEqual([]);
  });

  it("deleteEvent says read-only when nothing was deleted and the row is imported", async () => {
    const { client } = fakeClient({
      ...inFamily,
      "events.delete": [{ data: [], error: null }],
      "events.select": [{ data: imported(), error: null }],
    });
    expect(await deleteEvent(client, EVENT_ID)).toEqual({ status: "error", formError: FEED_COPY.importedReadOnly });
  });

  it("setImportedEventAssignments calls the RPC with the event and members", async () => {
    const { client, rpcs } = fakeClient({ "rpc.set_imported_event_assignments": [{ data: null, error: null }] });
    expect(await setImportedEventAssignments(client, EVENT_ID, [KID])).toEqual({ status: "ok", id: EVENT_ID });
    expect(rpcs).toEqual([
      { name: "set_imported_event_assignments", args: { p_event_id: EVENT_ID, p_member_ids: [KID] } },
    ]);
  });

  it("setImportedEventAssignments maps the RPC's keys to copy, and anything else to a generic failure", async () => {
    const cases: [string, unknown][] = [
      ["invalid_member", { status: "error", fieldErrors: { assignedMemberIds: EVENT_COPY.invalidMember } }],
      ["event_not_found", { status: "error", formError: EVENT_COPY.notFound }],
      ["not_imported", { status: "error", formError: EVENT_COPY.notFound }],
      [RAW, { status: "error", formError: EVENT_COPY.assignmentsFailed }],
    ];
    for (const [message, expected] of cases) {
      const { client } = fakeClient({
        "rpc.set_imported_event_assignments": [{ data: null, error: { code: "P0001", message } }],
      });
      expect(await setImportedEventAssignments(client, EVENT_ID, [KID])).toEqual(expected);
    }
  });

  it("setImportedEventAssignments needs a signed-in user", async () => {
    const { client } = fakeClient({}, null);
    expect(await setImportedEventAssignments(client, EVENT_ID, [])).toEqual({
      status: "error",
      formError: EVENT_COPY.notSignedIn,
    });
  });
});
