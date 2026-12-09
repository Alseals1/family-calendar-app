import { expect, test, type Locator, type Page } from "@playwright/test";
import { CALENDAR_COPY, COLOR_NAMES, EVENT_COPY, REPEAT_COPY } from "../src/lib/copy";
import { openNewEvent } from "./helpers/events";
import { createFamily } from "./helpers/family";
import { registerAndConfirm } from "./helpers/users";

// T21 (#76): recurring events end to end (D-20, D-24, D-27). Weekly and monthly series, the
// edit and delete scopes, and the cancelled occurrence. Runs at 1280x800 and 390x844. The agenda
// lists 30 days from its first day, so a weekly series shows up to five times. Made-up data only.

test.use({ timezoneId: "America/Chicago" });
test.setTimeout(180_000);

const DAY_MS = 86_400_000;
const addDays = (date: string, days: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Rows and chips are named "<title>, <when>…"; a cancelled one "Cancelled <title>, …". */
const rows = (page: Page, title: string) => page.getByRole("button", { name: new RegExp(`^${escape(title)},`) });
const cancelledRows = (page: Page, title: string) =>
  page.getByRole("button", { name: new RegExp(`^${escape(REPEAT_COPY.cancelled)} ${escape(title)},`) });

async function signUp(page: Page, tag: string) {
  await registerAndConfirm(page, tag);
  await createFamily(page, { familyName: "The Repeaters", colorName: COLOR_NAMES.teal });
}

/** Creates a series at 10:00 from `startDate` (default: the form's today) and returns its start date. */
async function createSeries(
  page: Page,
  { title, rule = "weekly", startDate, until }: { title: string; rule?: "weekly" | "monthly"; startDate?: string; until?: (start: string) => string },
): Promise<string> {
  const dialog = await openNewEvent(page);
  await dialog.getByLabel(EVENT_COPY.titleLabel).fill(title);
  if (startDate) await dialog.getByLabel(EVENT_COPY.startDateLabel).fill(startDate);
  await dialog.getByLabel(EVENT_COPY.startTimeLabel).fill("10:00");
  const start = await dialog.getByLabel(EVENT_COPY.startDateLabel).inputValue();
  await dialog.getByLabel(REPEAT_COPY.fieldLabel, { exact: true }).selectOption(rule);
  if (until) await dialog.getByLabel(REPEAT_COPY.untilLabel, { exact: true }).fill(until(start));
  await dialog.getByRole("button", { name: EVENT_COPY.save }).click();
  await expect(dialog).toBeHidden();
  return start;
}

async function closeDetailsIfOpen(page: Page) {
  const details = page.getByRole("dialog", { name: EVENT_COPY.detailsTitle });
  // After an edit the details can close on their own once the refresh drops the old occurrence key,
  // so a click that loses that race is fine. The dialog must end up hidden either way.
  if (await details.isVisible()) {
    await details
      .getByRole("button", { name: EVENT_COPY.close, exact: true })
      .first()
      .click({ timeout: 5_000 })
      .catch(() => undefined);
  }
  await expect(details).toBeHidden();
}

/** The scope dialog is a bottom sheet on a phone (below `sm`) and centred on desktop. */
async function expectSheetOnPhone(page: Page, dialog: Locator) {
  const viewport = page.viewportSize();
  const box = await dialog.boundingBox();
  if (!viewport || !box) throw new Error("No viewport or dialog box");
  if (viewport.width < 640) {
    expect(box.width).toBeCloseTo(viewport.width, 0);
    expect(box.y + box.height).toBeCloseTo(viewport.height, 0);
  } else {
    expect(box.x + box.width / 2).toBeCloseTo(viewport.width / 2, 0);
  }
}

async function editOccurrence(page: Page, occurrence: Locator, newTitle: string, scope: keyof typeof REPEAT_COPY.scopes) {
  await occurrence.click();
  const details = page.getByRole("dialog", { name: EVENT_COPY.detailsTitle });
  await details.getByRole("button", { name: EVENT_COPY.edit }).click();
  const edit = page.getByRole("dialog", { name: EVENT_COPY.editTitle });
  await edit.getByLabel(EVENT_COPY.titleLabel).fill(newTitle);
  await edit.getByRole("button", { name: EVENT_COPY.save }).click();
  const choice = page.getByRole("dialog", { name: REPEAT_COPY.editScopeTitle });
  await expect(choice).toBeVisible();
  await expectSheetOnPhone(page, choice);
  await choice.getByRole("radio", { name: REPEAT_COPY.scopes[scope] }).check({ force: true });
  await choice.getByRole("button", { name: EVENT_COPY.save }).click();
  await expect(page.getByText(EVENT_COPY.updated, { exact: true }).first()).toBeVisible();
  await expect(choice).toBeHidden();
  await expect(edit).toBeHidden();
  await closeDetailsIfOpen(page);
}

async function deleteOccurrence(page: Page, occurrence: Locator, scope: keyof typeof REPEAT_COPY.scopes) {
  await occurrence.click();
  const details = page.getByRole("dialog", { name: EVENT_COPY.detailsTitle });
  await details.getByRole("button", { name: EVENT_COPY.delete }).click();
  const choice = page.getByRole("dialog", { name: REPEAT_COPY.deleteScopeTitle });
  await expect(choice).toBeVisible();
  await choice.getByRole("radio", { name: REPEAT_COPY.scopes[scope] }).check({ force: true });
  await choice.getByRole("button", { name: EVENT_COPY.delete }).click();
  await expect(choice).toBeHidden();
  await expect(page.getByRole("dialog")).toHaveCount(0);
}

test("a weekly series with an end date shows each week until the end, in Agenda and Week", async ({ page }) => {
  await signUp(page, "repeat-until");
  await page.goto("/calendar?view=agenda");
  const start = await createSeries(page, { title: "Swim", until: (s) => addDays(s, 14) });

  // Agenda: three weeks, and nothing in the two later weeks the 30 days would also show.
  await expect(rows(page, "Swim")).toHaveCount(3);
  await rows(page, "Swim").first().click();
  const details = page.getByRole("dialog", { name: EVENT_COPY.detailsTitle });
  await expect(details.getByText(/^Repeats weekly on \w+day until /)).toBeVisible();
  await closeDetailsIfOpen(page);

  // Week: one in each of the three weeks from the start, none in the fourth.
  for (const [week, expected] of [1, 1, 1, 0].entries()) {
    await page.goto(`/calendar?view=week&date=${addDays(start, 7 * week)}`);
    await expect(page.getByRole("link", { name: CALENDAR_COPY.nextWeek })).toBeVisible();
    await expect(rows(page, "Swim")).toHaveCount(expected);
  }
});

test("edit scopes: this event, this and following, and all events keeping the past", async ({ page }) => {
  await signUp(page, "repeat-edit");
  await page.goto("/calendar?view=agenda");
  await createSeries(page, { title: "Chess" });
  await expect(rows(page, "Chess")).toHaveCount(5);

  // This event: only week 2 changes.
  await editOccurrence(page, rows(page, "Chess").nth(1), "Chess club", "this");
  await expect(rows(page, "Chess club")).toHaveCount(1);
  await expect(rows(page, "Chess")).toHaveCount(4);

  // This and following, from week 3: weeks 3 to 5 change, weeks 1 and 2 keep theirs.
  await editOccurrence(page, rows(page, "Chess").nth(1), "Chess league", "following");
  await expect(rows(page, "Chess league")).toHaveCount(3);
  await expect(rows(page, "Chess")).toHaveCount(1);
  await expect(rows(page, "Chess club")).toHaveCount(1);
});

test("all events keeps an occurrence that has already started", async ({ page }) => {
  await signUp(page, "repeat-all");
  await page.goto("/calendar?view=agenda");
  const dialog = await openNewEvent(page);
  const today = await dialog.getByLabel(EVENT_COPY.startDateLabel).inputValue();
  await dialog.getByRole("button", { name: EVENT_COPY.cancel }).click();
  const yesterday = addDays(today, -1);
  await createSeries(page, { title: "Piano", startDate: yesterday });

  await expect(rows(page, "Piano")).toHaveCount(4);
  await editOccurrence(page, rows(page, "Piano").first(), "Piano lessons", "all");
  await expect(rows(page, "Piano lessons")).toHaveCount(4);
  await expect(rows(page, "Piano")).toHaveCount(0);

  await page.goto(`/calendar?view=agenda&date=${yesterday}`);
  await expect(rows(page, "Piano")).toHaveCount(1);
  await expect(rows(page, "Piano lessons")).toHaveCount(4);
});

test("delete scopes: a cancelled week stays labelled, then following, then all", async ({ page }) => {
  await signUp(page, "repeat-delete");
  await page.goto("/calendar?view=agenda");
  await createSeries(page, { title: "Choir" });
  await expect(rows(page, "Choir")).toHaveCount(5);

  // This event: week 2 stays, labelled Cancelled and struck through.
  await deleteOccurrence(page, rows(page, "Choir").nth(1), "this");
  await expect(cancelledRows(page, "Choir")).toHaveCount(1);
  await expect(rows(page, "Choir")).toHaveCount(4);
  const cancelled = cancelledRows(page, "Choir").first();
  await expect(cancelled.getByText(REPEAT_COPY.cancelled, { exact: true })).toBeVisible();
  await expect(cancelled.getByText("Choir", { exact: true })).toHaveCSS("text-decoration-line", "line-through");

  // A cancelled occurrence has no Edit, and its delete offers only following and all.
  await cancelled.click();
  const details = page.getByRole("dialog", { name: EVENT_COPY.detailsTitle });
  await expect(details.getByText(REPEAT_COPY.cancelled, { exact: true })).toBeVisible();
  await expect(details.getByRole("button", { name: EVENT_COPY.edit })).toHaveCount(0);
  await details.getByRole("button", { name: EVENT_COPY.delete }).click();
  const choice = page.getByRole("dialog", { name: REPEAT_COPY.deleteScopeTitle });
  await expect(choice.getByRole("radio")).toHaveCount(2);
  await choice.getByRole("button", { name: EVENT_COPY.cancel }).click();
  await closeDetailsIfOpen(page);

  // This and following, from week 3: weeks 3 to 5 disappear, not shown as cancelled.
  await deleteOccurrence(page, rows(page, "Choir").nth(1), "following");
  await expect(rows(page, "Choir")).toHaveCount(1);
  await expect(cancelledRows(page, "Choir")).toHaveCount(1);

  // All events: the whole series goes.
  await deleteOccurrence(page, rows(page, "Choir").first(), "all");
  await expect(rows(page, "Choir")).toHaveCount(0);
  await expect(cancelledRows(page, "Choir")).toHaveCount(0);
});

test("monthly on the 31st skips a month without one", async ({ page }) => {
  await signUp(page, "repeat-monthly");
  await page.goto("/calendar?view=agenda");
  const dialog = await openNewEvent(page);
  await dialog.getByLabel(EVENT_COPY.titleLabel).fill("Rent");
  await dialog.getByLabel(EVENT_COPY.startDateLabel).fill("2027-01-31");
  await dialog.getByLabel(REPEAT_COPY.fieldLabel, { exact: true }).selectOption("monthly");
  await expect(dialog.getByText(REPEAT_COPY.skipHint(31))).toBeVisible();
  await dialog.getByRole("button", { name: EVENT_COPY.save }).click();
  await expect(dialog).toBeHidden();

  await page.goto("/calendar?view=agenda&date=2027-03-15");
  await expect(rows(page, "Rent")).toHaveCount(1);
  // April has 30 days: no occurrence in it.
  await page.goto("/calendar?view=agenda&date=2027-04-01");
  await expect(page.getByText(CALENDAR_COPY.noEventsAgenda)).toBeVisible();
  await expect(rows(page, "Rent")).toHaveCount(0);
});
