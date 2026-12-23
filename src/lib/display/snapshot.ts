import { z } from "zod";
import type { DateRange } from "@/lib/dates/ranges";
import { toCalendarEvent } from "@/lib/events/queries";
import { expandOccurrences } from "@/lib/events/recurrence";
import { REPEAT_RULES, type CalendarEvent } from "@/lib/events/schema";
import type { FilterMember } from "@/lib/events/scope-filter";

/**
 * Stands in for the creator and family of every event on the display. The database sends neither,
 * and this is not a real id, so nothing on the screen can depend on who made an event.
 */
export const DISPLAY_CREATOR = "wall-display";

const instant = z.iso.datetime({ offset: true });

// The answer of `display_snapshot`. zod drops any key that is not named here.
const snapshotSchema = z.object({
  members: z.array(
    z.object({ id: z.string(), name: z.string(), color: z.string(), kind: z.enum(["adult", "child"]) }),
  ),
  events: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      start_time: instant,
      end_time: instant,
      is_all_day: z.boolean(),
      repeat_rule: z.enum(REPEAT_RULES).nullable(),
      repeat_until: z.string().nullable(),
      repeat_time_zone: z.string().nullable(),
      series_id: z.string().nullable(),
      occurrence_date: z.string().nullable(),
      is_cancelled: z.boolean(),
    }),
  ),
  assignments: z.array(z.object({ event_id: z.string(), member_id: z.string() })),
});

export type DisplayMember = z.infer<typeof snapshotSchema>["members"][number];
export type DisplayData = { members: DisplayMember[]; events: CalendarEvent[] };

/**
 * The members and the expanded events the display draws, from the database's answer. Throws on a
 * payload of another shape. The rows were already limited to Family events by the database.
 */
export function toDisplayData(json: unknown, range: DateRange): DisplayData {
  const { members, events, assignments } = snapshotSchema.parse(json);
  const rows = events.map((event) =>
    toCalendarEvent({
      ...event,
      family_id: DISPLAY_CREATOR,
      created_by: DISPLAY_CREATOR,
      description: null,
      location: null,
      visibility: "family",
      calendar_type: "family",
      event_assignments: assignments
        .filter((a) => a.event_id === event.id)
        .map((a) => ({ family_member_id: a.member_id })),
    }),
  );
  const masters = rows.filter((row) => row.repeat);
  const repeatOf = new Map(masters.map((master) => [master.id, master.repeat]));
  return {
    members,
    events: expandOccurrences(
      {
        singles: rows.filter((row) => !row.seriesId),
        masters,
        // An override shows its series' rule, as in listEventsInRange.
        overrides: rows
          .filter((row) => row.occurrenceDate)
          .map((row) => ({ ...row, repeat: repeatOf.get(row.seriesId ?? "") ?? null })),
      },
      range,
    ),
  };
}

/** The members as the event rows expect them. No one has a login here. */
export function toFilterMembers(members: DisplayMember[]): FilterMember[] {
  return members.map((m) => ({
    id: m.id,
    user_id: null,
    member_name: m.name,
    member_type: m.kind,
    calendar_color: m.color,
  }));
}
