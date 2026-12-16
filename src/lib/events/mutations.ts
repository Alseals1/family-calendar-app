import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { myFamilyId } from "@/lib/auth/family";
import { EVENT_COPY, FEED_COPY, REPEAT_COPY } from "@/lib/copy";
import { isImported } from "./permissions";
import { getEvent } from "./queries";
import { calendarTypeFor, type CalendarEvent, type EventInput, type OccurrenceTarget } from "./schema";
import type { EventActionResult, EventField } from "./form-state";

// Writes for events and their assignments. They take the Supabase client as an argument, so the
// server actions pass the request's client and the integration test passes a signed-in local user.
// Row level security is the permission guard; the checks here only give clear messages.

type Client = SupabaseClient<Database>;
type DbError = { code?: string; message?: string } | null;

const FOREIGN_KEY_VIOLATION = "23503";
const UNIQUE_VIOLATION = "23505";

const failure = (formError: string): EventActionResult => ({ status: "error", formError });

/** Never returns the database's own error text. */
function writeError(error: NonNullable<DbError>, fallback: string): EventActionResult {
  if (error.code === FOREIGN_KEY_VIOLATION || error.code === UNIQUE_VIOLATION) {
    return { status: "error", fieldErrors: { assignedMemberIds: EVENT_COPY.invalidMember } };
  }
  return failure(fallback);
}

async function signedIn(supabase: Client): Promise<{ userId: string; familyId: string } | EventActionResult> {
  const { data } = await supabase.auth.getUser();
  if (!data.user) return failure(EVENT_COPY.notSignedIn);
  const familyId = await myFamilyId(supabase, data.user.id);
  if (!familyId) return failure(EVENT_COPY.noFamily);
  return { userId: data.user.id, familyId };
}

function isFailure(value: { userId: string; familyId: string } | EventActionResult): value is EventActionResult {
  return "status" in value;
}

function repeatColumns(input: EventInput) {
  const repeating = input.repeatRule !== "none";
  return {
    repeat_rule: repeating ? input.repeatRule : null,
    repeat_until: repeating ? input.repeatUntil : null,
    repeat_time_zone: repeating ? input.timeZone : null,
  };
}

function eventColumns(input: EventInput) {
  return {
    title: input.title,
    description: input.description,
    location: input.location,
    start_time: input.startTime,
    end_time: input.endTime,
    is_all_day: input.isAllDay,
    visibility: input.visibility,
    calendar_type: calendarTypeFor(input.visibility),
    ...repeatColumns(input),
  };
}

/** A series master or an occurrence: changed only through the scoped RPCs (T21). */
function isSeriesRow(event: CalendarEvent): boolean {
  return event.seriesId !== null || event.repeat !== null;
}

export async function createEvent(supabase: Client, input: EventInput): Promise<EventActionResult> {
  const who = await signedIn(supabase);
  if (isFailure(who)) return who;

  const { data, error } = await supabase
    .from("events")
    .insert({ family_id: who.familyId, created_by: who.userId, ...eventColumns(input) })
    .select("id")
    .single();
  if (error || !data) return failure(EVENT_COPY.saveFailed);

  if (input.assignedMemberIds.length > 0) {
    const { error: assignError } = await supabase.from("event_assignments").insert(
      input.assignedMemberIds.map((memberId) => ({
        event_id: data.id,
        family_member_id: memberId,
        family_id: who.familyId,
      })),
    );
    if (assignError) {
      // Do not leave an event behind without the members the person chose.
      await supabase.from("events").delete().eq("id", data.id);
      return writeError(assignError, EVENT_COPY.saveFailed);
    }
  }
  return { status: "ok", id: data.id };
}

export async function updateEvent(
  supabase: Client,
  id: string,
  input: EventInput,
): Promise<EventActionResult> {
  const who = await signedIn(supabase);
  if (isFailure(who)) return who;

  const existing = await getEvent(supabase, id);
  if (!existing) return failure(EVENT_COPY.notFound);
  // T23: imported rows are read-only (RLS refuses them too).
  if (isImported(existing)) return failure(FEED_COPY.importedReadOnly);
  // A single event may become a series here (spec criterion 11); a series row needs a scope.
  if (isSeriesRow(existing)) return failure(EVENT_COPY.seriesNeedsScope);

  if (existing.created_by !== who.userId) {
    // Another adult may edit only family events, and may not change who sees them.
    if (existing.visibility !== "family") return failure(EVENT_COPY.forbidden);
    if (input.visibility !== "family") {
      return { status: "error", fieldErrors: { visibility: EVENT_COPY.visibilityLocked } };
    }
  }

  const { data, error } = await supabase
    .from("events")
    .update(eventColumns(input))
    .eq("id", id)
    .select("id");
  if (error) return writeError(error, EVENT_COPY.saveFailed);
  if (!data || data.length === 0) return failure(EVENT_COPY.forbidden);

  const wanted = new Set(input.assignedMemberIds);
  const current = new Set(existing.assignedMemberIds);
  const removed = [...current].filter((memberId) => !wanted.has(memberId));
  const added = [...wanted].filter((memberId) => !current.has(memberId));

  // Add first, so a failed insert never loses assignments that were already there.
  if (added.length > 0) {
    const { error: addError } = await supabase.from("event_assignments").insert(
      added.map((memberId) => ({ event_id: id, family_member_id: memberId, family_id: who.familyId })),
    );
    if (addError) return writeError(addError, EVENT_COPY.assignmentsFailed);
  }
  if (removed.length > 0) {
    const { error: removeError } = await supabase
      .from("event_assignments")
      .delete()
      .eq("event_id", id)
      .in("family_member_id", removed);
    if (removeError) return failure(EVENT_COPY.assignmentsFailed);
  }
  return { status: "ok", id };
}

export async function deleteEvent(supabase: Client, id: string): Promise<EventActionResult> {
  const who = await signedIn(supabase);
  if (isFailure(who)) return who;

  const { data, error } = await supabase
    .from("events")
    .delete()
    .eq("id", id)
    .is("repeat_rule", null)
    .is("series_id", null)
    .select("id");
  if (error) return failure(EVENT_COPY.deleteFailed);
  if (!data || data.length === 0) {
    // RLS hides events the person may not see or delete, so both look the same. A series row
    // is left alone: it needs a scope.
    const existing = await getEvent(supabase, id);
    if (existing && isImported(existing)) return failure(FEED_COPY.importedReadOnly);
    return failure(existing && isSeriesRow(existing) ? EVENT_COPY.seriesNeedsScope : EVENT_COPY.notFound);
  }
  return { status: "ok", id };
}

// ---------------------------------------------------------------------------------------------
// Occurrences of a series (T21): both go through security definer RPCs that check the rights
// (EVT-8, D-03) and keep the series' privacy (supabase/migrations/20261206190000_recurring_events.sql).
// ---------------------------------------------------------------------------------------------

/** The RPCs' stable error keys, mapped to copy. Anything else falls back to a generic failure. */
const OCCURRENCE_ERRORS: Record<string, { formError: string } | { field: EventField; message: string }> = {
  "not authenticated": { formError: EVENT_COPY.notSignedIn },
  not_family_adult: { formError: EVENT_COPY.noFamily },
  event_not_found: { formError: EVENT_COPY.notFound },
  forbidden: { formError: EVENT_COPY.forbidden },
  not_an_occurrence: { formError: REPEAT_COPY.notAnOccurrence },
  series_ended: { formError: REPEAT_COPY.seriesEnded },
  occurrence_cancelled: { formError: REPEAT_COPY.occurrenceCancelled },
  scope_this_series_fields: { formError: REPEAT_COPY.scopeThisSeriesFields },
  invalid_time_zone: { formError: REPEAT_COPY.timeZoneInvalid },
  visibility_creator_only: { field: "visibility", message: EVENT_COPY.visibilityLocked },
  invalid_member: { field: "assignedMemberIds", message: EVENT_COPY.invalidMember },
  repeat_until_before_start: { field: "repeatUntil", message: REPEAT_COPY.untilBeforeStart },
  occurrence_too_long: { field: "endTime", message: REPEAT_COPY.occurrenceTooLong },
};

function occurrenceError(error: NonNullable<DbError>, fallback: string): EventActionResult {
  const mapped = OCCURRENCE_ERRORS[error.message ?? ""];
  if (!mapped) return failure(fallback);
  if ("formError" in mapped) return failure(mapped.formError);
  return { status: "error", fieldErrors: { [mapped.field]: mapped.message } };
}

// The generated RPC Args type every parameter as non-null, but PostgREST passes JSON null as SQL
// null, which these optional arguments mean ("no description", "does not repeat").
function nullable<T>(value: T | null): T {
  return value as T;
}

/** The RPCs find the family themselves; only a missing session is worth a round trip less. */
async function hasUser(supabase: Client): Promise<boolean> {
  const { data } = await supabase.auth.getUser();
  return data.user !== null;
}

/** Saves an edited occurrence with the chosen scope. Returns the id of the series that now holds it. */
export async function editOccurrence(
  supabase: Client,
  target: OccurrenceTarget,
  input: EventInput,
): Promise<EventActionResult> {
  if (!(await hasUser(supabase))) return failure(EVENT_COPY.notSignedIn);

  // "This event" never changes the rule (spec criterion 8): the database refuses one that does.
  // A series keeps the zone it was created in (criterion 4), so the viewer's zone is never sent:
  // someone editing from another zone must not move the series' wall-clock time or weekday.
  const repeat = target.scope === "this" ? { repeat_rule: null, repeat_until: null } : repeatColumns(input);
  const { data, error } = await supabase.rpc("edit_event_occurrence", {
    p_event_id: target.eventId,
    p_occurrence_date: target.occurrenceDate,
    p_scope: target.scope,
    p_title: input.title,
    p_description: nullable(input.description),
    p_location: nullable(input.location),
    p_start: input.startTime,
    p_end: input.endTime,
    p_is_all_day: input.isAllDay,
    p_visibility: input.visibility,
    p_repeat_rule: nullable(repeat.repeat_rule),
    p_repeat_until: nullable(repeat.repeat_until),
    p_repeat_time_zone: nullable<string>(null),
    p_member_ids: input.assignedMemberIds,
  });
  if (error) return occurrenceError(error, EVENT_COPY.saveFailed);
  return { status: "ok", id: (data as string | null) ?? target.eventId };
}

/** Cancels one occurrence, ends the series before it, or deletes the series (D-20, D-27). */
export async function deleteOccurrence(supabase: Client, target: OccurrenceTarget): Promise<EventActionResult> {
  if (!(await hasUser(supabase))) return failure(EVENT_COPY.notSignedIn);

  const { error } = await supabase.rpc("delete_event_occurrence", {
    p_event_id: target.eventId,
    p_occurrence_date: target.occurrenceDate,
    p_scope: target.scope,
  });
  if (error) return occurrenceError(error, EVENT_COPY.deleteFailed);
  return { status: "ok", id: target.eventId };
}

// ---------------------------------------------------------------------------------------------
// Imported events (T23, #78; D-26, D-34): any adult of the family sets who one is for, on every
// date of the same feed and UID, through a security definer RPC. Direct writes are refused.
// ---------------------------------------------------------------------------------------------

const IMPORTED_ASSIGN_ERRORS: Record<string, EventActionResult> = {
  "not authenticated": failure(EVENT_COPY.notSignedIn),
  not_family_adult: failure(EVENT_COPY.noFamily),
  event_not_found: failure(EVENT_COPY.notFound),
  not_imported: failure(EVENT_COPY.notFound),
  invalid_member: { status: "error", fieldErrors: { assignedMemberIds: EVENT_COPY.invalidMember } },
};

export async function setImportedEventAssignments(
  supabase: Client,
  eventId: string,
  memberIds: string[],
): Promise<EventActionResult> {
  if (!(await hasUser(supabase))) return failure(EVENT_COPY.notSignedIn);
  const { error } = await supabase.rpc("set_imported_event_assignments", {
    p_event_id: eventId,
    p_member_ids: memberIds,
  });
  if (error) return IMPORTED_ASSIGN_ERRORS[error.message ?? ""] ?? failure(EVENT_COPY.assignmentsFailed);
  return { status: "ok", id: eventId };
}
