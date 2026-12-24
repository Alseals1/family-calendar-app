import { expect, type Locator, type Page } from "@playwright/test";
import { EVENT_COPY, REPEAT_COPY, VISIBILITY_LABELS } from "../../src/lib/copy";
import { signInToApi, type Credentials } from "./api";

export type EventVisibility = "private" | "shared" | "family";

/** Opens the New event dialog from the page header. Exact: each day on the grid is "New event on <day>". */
export async function openNewEvent(page: Page): Promise<Locator> {
  await page.getByRole("button", { name: EVENT_COPY.newEventButton, exact: true }).click();
  const dialog = page.getByRole("dialog", { name: EVENT_COPY.createTitle });
  await expect(dialog).toBeVisible();
  return dialog;
}

/**
 * Creates an event for today and waits for the dialog to close. `start` and `end` are "HH:MM"
 * (24-hour); leave them out for the form's defaults. `repeat` makes it a series from today.
 */
export async function createEvent(
  page: Page,
  {
    title,
    visibility,
    members = [],
    start,
    end,
    repeat,
  }: {
    title: string;
    visibility?: EventVisibility;
    members?: string[];
    start?: string;
    end?: string;
    repeat?: "weekly" | "monthly";
  },
) {
  const dialog = await openNewEvent(page);
  await dialog.getByLabel(EVENT_COPY.titleLabel).fill(title);
  // Start first: changing it may move the end, so the end is set after.
  if (start) await dialog.getByLabel(EVENT_COPY.startTimeLabel).fill(start);
  if (end) await dialog.getByLabel(EVENT_COPY.endTimeLabel).fill(end);
  if (repeat) await dialog.getByLabel(REPEAT_COPY.fieldLabel, { exact: true }).selectOption(repeat);
  if (visibility) await dialog.getByRole("radio", { name: VISIBILITY_LABELS[visibility] }).check({ force: true });
  for (const member of members) await dialog.getByRole("checkbox", { name: member }).check({ force: true });
  await dialog.getByRole("button", { name: EVENT_COPY.save }).click();
  await expect(dialog).toBeHidden();
}

/** Opens the event from its row or chip, edits only its visibility, saves and closes the details. */
export async function setVisibility(page: Page, title: string, visibility: EventVisibility) {
  await page.getByRole("button", { name: new RegExp(`^${title},`) }).click();
  const details = page.getByRole("dialog", { name: EVENT_COPY.detailsTitle });
  await details.getByRole("button", { name: EVENT_COPY.edit }).click();
  const edit = page.getByRole("dialog", { name: EVENT_COPY.editTitle });
  await edit.getByRole("radio", { name: VISIBILITY_LABELS[visibility] }).check({ force: true });
  await edit.getByRole("button", { name: EVENT_COPY.save }).click();
  await expect(edit).toBeHidden();
  await details.getByRole("button", { name: EVENT_COPY.close, exact: true }).first().click();
  await expect(details).toBeHidden();
}

export type NewEvent = {
  title: string;
  visibility: EventVisibility;
  /** ISO instants. */
  start: string;
  end: string;
  /** `start` and `end` are then midnights in UTC (`toAllDayRange`). */
  allDay?: boolean;
  memberIds?: string[];
};

/** Adds events at exact times as this adult, for tests that need a set day around "now". */
export async function insertEvents(adult: Credentials, events: NewEvent[]) {
  const { client, userId, familyId } = await signInToApi(adult);
  for (const event of events) {
    const created = await client
      .from("events")
      .insert({
        family_id: familyId,
        created_by: userId,
        title: event.title,
        start_time: event.start,
        end_time: event.end,
        is_all_day: event.allDay ?? false,
        visibility: event.visibility,
        calendar_type: event.visibility === "family" ? "family" : "personal",
      })
      .select("id")
      .single();
    if (created.error) throw created.error;
    const rows = (event.memberIds ?? []).map((id) => ({
      event_id: created.data.id,
      family_member_id: id,
      family_id: familyId,
    }));
    if (rows.length === 0) continue;
    const assigned = await client.from("event_assignments").insert(rows);
    if (assigned.error) throw assigned.error;
  }
}

/** Deletes every event this adult can see, for a test that goes through several kinds of day. */
export async function deleteAllEvents(adult: Credentials) {
  const { client, familyId } = await signInToApi(adult);
  const { error } = await client.from("events").delete().eq("family_id", familyId);
  if (error) throw error;
}
