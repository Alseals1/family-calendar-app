import { expect, type Locator, type Page } from "@playwright/test";
import { EVENT_COPY, VISIBILITY_LABELS } from "../../src/lib/copy";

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
 * (24-hour); leave them out for the form's defaults.
 */
export async function createEvent(
  page: Page,
  {
    title,
    visibility,
    members = [],
    start,
    end,
  }: { title: string; visibility?: EventVisibility; members?: string[]; start?: string; end?: string },
) {
  const dialog = await openNewEvent(page);
  await dialog.getByLabel(EVENT_COPY.titleLabel).fill(title);
  // Start first: changing it may move the end, so the end is set after.
  if (start) await dialog.getByLabel(EVENT_COPY.startTimeLabel).fill(start);
  if (end) await dialog.getByLabel(EVENT_COPY.endTimeLabel).fill(end);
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
