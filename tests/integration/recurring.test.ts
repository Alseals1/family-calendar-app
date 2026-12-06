import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listEventsInRange } from "@/lib/events/queries";
import {
  anonClient,
  cleanup,
  createFamilies,
  createUser,
  type Families,
  type TestUser,
} from "./helpers/fixtures";

// Recurring series through PostgREST with real JWTs (T21, #76; PRD section 4, D-03, D-20).
// A and B share F1 (with child K1); C is in F2. A makes a private and a family weekly series
// through the API, cancels one week of the private series, and B and C try to see or change
// it. Made-up people and data on the local stack only.

let a: TestUser;
let b: TestUser;
let c: TestUser;
let families: Families;
let privateSeries = "";
let familySeries = "";

async function insertSeries(user: TestUser, visibility: "private" | "family", title: string) {
  const { data, error } = await user.client
    .from("events")
    .insert({
      family_id: families.f1,
      created_by: user.id,
      title,
      start_time: "2030-01-01T10:00:00Z",
      end_time: "2030-01-01T11:00:00Z",
      visibility,
      calendar_type: visibility === "family" ? "family" : "personal",
      repeat_rule: "weekly",
      repeat_time_zone: "Europe/London",
    })
    .select("id")
    .single();
  if (error) throw error;
  return data.id;
}

// The generated RPC Args type every parameter as non-null, but PostgREST passes JSON null as
// SQL null, which these optional fields mean.
const NULL_TEXT = null as unknown as string;

function editArgs(eventId: string, occurrenceDate: string, title: string, visibility: string) {
  return {
    p_event_id: eventId,
    p_occurrence_date: occurrenceDate,
    p_scope: "this",
    p_title: title,
    p_description: NULL_TEXT,
    p_location: NULL_TEXT,
    p_start: `${occurrenceDate}T14:00:00Z`,
    p_end: `${occurrenceDate}T15:00:00Z`,
    p_is_all_day: false,
    p_visibility: visibility,
    p_repeat_rule: NULL_TEXT,
    p_repeat_until: NULL_TEXT,
    p_repeat_time_zone: NULL_TEXT,
    p_member_ids: [],
  };
}

beforeAll(async () => {
  a = await createUser("alex");
  b = await createUser("sam");
  c = await createUser("jordan");
  families = createFamilies({ a: a.id, b: b.id, c: c.id });

  privateSeries = await insertSeries(a, "private", "Therapy");
  familySeries = await insertSeries(a, "family", "Swim practice");
  const assign = await a.client
    .from("event_assignments")
    .insert({ event_id: privateSeries, family_member_id: families.k1, family_id: families.f1 });
  if (assign.error) throw assign.error;
  const cancel = await a.client.rpc("delete_event_occurrence", {
    p_event_id: privateSeries,
    p_occurrence_date: "2030-01-08",
    p_scope: "this",
  });
  if (cancel.error) throw cancel.error;
});

afterAll(() => {
  const users = [a, b, c].filter(Boolean).map((user) => user.id);
  cleanup({ families: families ? [families.f1, families.f2] : [], users });
});

describe("a private series", () => {
  it("is whole for its creator: the master and the cancelled week", async () => {
    const { data, error } = await a.client
      .from("events")
      .select("id, series_id, occurrence_date, is_cancelled")
      .or(`id.eq.${privateSeries},series_id.eq.${privateSeries}`);
    expect(error).toBeNull();
    expect(data).toHaveLength(2);
    expect(data?.find((row) => row.series_id === privateSeries)).toMatchObject({
      occurrence_date: "2030-01-08",
      is_cancelled: true,
    });
  });

  it("gives the other adult no master, no override and no assignment", async () => {
    const events = await b.client
      .from("events")
      .select("id")
      .or(`id.eq.${privateSeries},series_id.eq.${privateSeries}`);
    expect(events.error).toBeNull();
    expect(events.data).toEqual([]);
    const assignments = await b.client
      .from("event_assignments")
      .select("id")
      .eq("event_id", privateSeries);
    expect(assignments.data).toEqual([]);
  });

  it("is not found through either RPC for the other adult, and nothing changes", async () => {
    const edit = await b.client.rpc(
      "edit_event_occurrence",
      editArgs(privateSeries, "2030-01-15", "Hijack", "private"),
    );
    expect(edit.error?.message).toBe("event_not_found");
    const del = await b.client.rpc("delete_event_occurrence", {
      p_event_id: privateSeries,
      p_occurrence_date: "2030-01-01",
      p_scope: "all",
    });
    expect(del.error?.message).toBe("event_not_found");
    const { data } = await a.client
      .from("events")
      .select("id")
      .or(`id.eq.${privateSeries},series_id.eq.${privateSeries}`);
    expect(data).toHaveLength(2);
  });

  it("is not found for another family or anon", async () => {
    const edit = await c.client.rpc(
      "edit_event_occurrence",
      editArgs(privateSeries, "2030-01-15", "Hijack", "private"),
    );
    expect(edit.error?.message).toBe("event_not_found");
    const read = await anonClient().from("events").select("id").eq("id", privateSeries);
    expect(read.data ?? []).toEqual([]);
    const anon = await anonClient().rpc("delete_event_occurrence", {
      p_event_id: privateSeries,
      p_occurrence_date: "2030-01-01",
      p_scope: "all",
    });
    expect(anon.error).not.toBeNull();
  });
});

describe("a family series (D-03)", () => {
  it("lets the other adult change one week, keeping the creator and visibility", async () => {
    const { data: masterId, error } = await b.client.rpc(
      "edit_event_occurrence",
      editArgs(familySeries, "2030-01-15", "Swim moved", "family"),
    );
    expect(error).toBeNull();
    expect(masterId).toBe(familySeries);
    const { data } = await a.client
      .from("events")
      .select("title, created_by, visibility")
      .eq("series_id", familySeries)
      .eq("occurrence_date", "2030-01-15")
      .single();
    expect(data).toEqual({ title: "Swim moved", created_by: a.id, visibility: "family" });
  });

  it("refuses the other adult changing the series' visibility", async () => {
    const args = { ...editArgs(familySeries, "2030-01-22", "Mine now", "private"), p_scope: "all" };
    const { error } = await b.client.rpc("edit_event_occurrence", {
      ...args,
      p_repeat_rule: "weekly",
      p_repeat_time_zone: "Europe/London",
    });
    expect(error?.message).toBe("visibility_creator_only");
  });
});

describe("listEventsInRange (part 2)", () => {
  const january = { start: new Date("2030-01-01T00:00:00Z"), end: new Date("2030-02-01T00:00:00Z") };

  it("expands the creator's series into occurrences, keeping the cancelled week", async () => {
    const events = await listEventsInRange(a.client, january);
    const therapy = events.filter((e) => e.seriesId === privateSeries);
    expect(therapy.map((e) => e.occurrenceDate)).toEqual(["2030-01-01", "2030-01-08", "2030-01-15", "2030-01-22", "2030-01-29"]);
    expect(therapy.find((e) => e.occurrenceDate === "2030-01-08")?.isCancelled).toBe(true);
    expect(new Set(events.map((e) => e.key)).size).toBe(events.length);
  });

  it("gives the other adult no occurrence of a private series, and the family series with B's change", async () => {
    const events = await listEventsInRange(b.client, january);
    expect(events.some((e) => e.seriesId === privateSeries || e.title === "Therapy")).toBe(false);
    const swim = events.filter((e) => e.seriesId === familySeries);
    expect(swim).toHaveLength(5);
    expect(swim.find((e) => e.occurrenceDate === "2030-01-15")?.title).toBe("Swim moved");
  });
});
