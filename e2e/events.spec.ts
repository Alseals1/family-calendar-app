import { expect, test, type Page } from "@playwright/test";
import { COLOR_NAMES, EVENT_COPY, VISIBILITY_LABELS } from "../src/lib/copy";
import { addChild } from "./helpers/children";
import { createFamily } from "./helpers/family";
import { registerAndConfirm } from "./helpers/users";

// T12: create, view, edit and delete events. Runs at 1280x800 (a dialog) and 390x844 (a sheet).
// Events are drawn as chips on the month grid (T13); a chip opens the details dialog.

async function openNewEvent(page: Page) {
  // Exact: each day on the grid is a button named "New event on <day>".
  await page.getByRole("button", { name: EVENT_COPY.newEventButton, exact: true }).click();
  const dialog = page.getByRole("dialog", { name: EVENT_COPY.createTitle });
  await expect(dialog).toBeVisible();
  return dialog;
}

test("create, view, edit and delete an event", { tag: ["@ac-14"] }, async ({ page }) => {
  await registerAndConfirm(page, "events");
  await createFamily(page, { familyName: "The Smiths", colorName: COLOR_NAMES.blue });

  const dialog = await openNewEvent(page);
  await dialog.getByLabel(EVENT_COPY.titleLabel).fill("Dentist");
  await dialog.getByRole("button", { name: EVENT_COPY.save }).click();
  await expect(page.getByText(EVENT_COPY.created, { exact: true })).toBeVisible();
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: /Dentist/ }).click();
  const details = page.getByRole("dialog", { name: EVENT_COPY.detailsTitle });
  await expect(details).toBeVisible();
  await expect(details.getByText("Dentist")).toBeVisible();
  await expect(details.getByText(VISIBILITY_LABELS.private)).toBeVisible();

  await details.getByRole("button", { name: EVENT_COPY.edit }).click();
  const edit = page.getByRole("dialog", { name: EVENT_COPY.editTitle });
  await expect(edit.getByLabel(EVENT_COPY.titleLabel)).toHaveValue("Dentist");
  await edit.getByLabel(EVENT_COPY.titleLabel).fill("Dentist checkup");
  await edit.getByRole("button", { name: EVENT_COPY.save }).click();
  await expect(page.getByText(EVENT_COPY.updated, { exact: true })).toBeVisible();
  await expect(details.getByText("Dentist checkup")).toBeVisible();

  await details.getByRole("button", { name: EVENT_COPY.delete }).click();
  const confirm = page.getByRole("dialog", { name: EVENT_COPY.deleteConfirmTitle });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: EVENT_COPY.deleteConfirm }).click();
  await expect(page.getByText(EVENT_COPY.deleted, { exact: true })).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Dentist checkup/ })).toHaveCount(0);
});

test("cancelling the delete confirm keeps the event", async ({ page }) => {
  await registerAndConfirm(page, "events-cancel");
  await createFamily(page, { familyName: "The Joneses", colorName: COLOR_NAMES.orange });

  const dialog = await openNewEvent(page);
  await dialog.getByLabel(EVENT_COPY.titleLabel).fill("Piano");
  await dialog.getByRole("button", { name: EVENT_COPY.save }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: /Piano/ }).click();
  await page.getByRole("dialog", { name: EVENT_COPY.detailsTitle }).getByRole("button", { name: EVENT_COPY.delete }).click();
  const confirm = page.getByRole("dialog", { name: EVENT_COPY.deleteConfirmTitle });
  await confirm.getByRole("button", { name: EVENT_COPY.cancel }).click();
  await expect(confirm).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("button", { name: /Piano/ })).toBeVisible();
});

test("an end before the start shows an error and does not save", async ({ page }) => {
  await registerAndConfirm(page, "events-invalid");
  await createFamily(page, { familyName: "The Lees", colorName: COLOR_NAMES.teal });

  const dialog = await openNewEvent(page);
  await dialog.getByLabel(EVENT_COPY.titleLabel).fill("Backwards");
  // Moving the start moves the end with it, so set the start first and then pull the end back before it.
  await dialog.getByLabel(EVENT_COPY.startTimeLabel).fill("12:00");
  await dialog.getByLabel(EVENT_COPY.endDateLabel).fill(await dialog.getByLabel(EVENT_COPY.startDateLabel).inputValue());
  await dialog.getByLabel(EVENT_COPY.endTimeLabel).fill("00:00");
  await dialog.getByRole("button", { name: EVENT_COPY.save }).click();
  await expect(dialog.getByText(EVENT_COPY.endBeforeStart)).toBeVisible();
  await expect(dialog).toBeVisible();
});

test("an event assigned to a child with Family visibility shows both in the details", { tag: ["@ac-7", "@ac-8"] }, async ({ page }) => {
  const adult = await registerAndConfirm(page, "events-mia");
  await createFamily(page, { familyName: "The Garcias", colorName: COLOR_NAMES.purple });
  await addChild(adult, { name: "Mia", color: "#16a34a" });
  await page.goto("/calendar");

  const dialog = await openNewEvent(page);
  await dialog.getByLabel(EVENT_COPY.titleLabel).fill("Soccer Practice");
  await dialog.getByRole("checkbox", { name: "Mia" }).check({ force: true });
  await dialog.getByRole("radio", { name: VISIBILITY_LABELS.family }).check();
  await dialog.getByRole("button", { name: EVENT_COPY.save }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: /Soccer Practice/ }).click();
  const details = page.getByRole("dialog", { name: EVENT_COPY.detailsTitle });
  await expect(details.getByText("Mia")).toBeVisible();
  await expect(details.getByText(VISIBILITY_LABELS.family)).toBeVisible();
});

test("an all-day event shows All day in the details", async ({ page }) => {
  await registerAndConfirm(page, "events-allday");
  await createFamily(page, { familyName: "The Kims", colorName: COLOR_NAMES.red });

  const dialog = await openNewEvent(page);
  await dialog.getByLabel(EVENT_COPY.titleLabel).fill("Field trip");
  await dialog.getByLabel(EVENT_COPY.allDayLabel).check();
  await expect(dialog.getByLabel(EVENT_COPY.startTimeLabel)).toHaveCount(0);
  await dialog.getByRole("button", { name: EVENT_COPY.save }).click();
  await expect(dialog).toBeHidden();

  await page.getByRole("button", { name: /Field trip/ }).click();
  await expect(page.getByRole("dialog", { name: EVENT_COPY.detailsTitle }).getByText(/All day/)).toBeVisible();
});

test("the form is a bottom sheet on a phone and a centred dialog on desktop, and Esc closes it", { tag: ["@ac-16"] }, async ({ page }, testInfo) => {
  await registerAndConfirm(page, "events-layout");
  await createFamily(page, { familyName: "The Okafors", colorName: COLOR_NAMES.pink });

  const dialog = await openNewEvent(page);
  const viewport = page.viewportSize();
  const box = await dialog.boundingBox();
  if (!viewport || !box) throw new Error("No viewport or dialog box");
  if (viewport.width < 640) {
    expect(box.x).toBeCloseTo(0, 0);
    expect(box.width).toBeCloseTo(viewport.width, 0);
    expect(box.y + box.height).toBeCloseTo(viewport.height, 0);
    expect(box.height).toBeLessThanOrEqual(viewport.height * 0.9 + 1);
  } else {
    expect(box.width).toBeLessThanOrEqual(512);
    expect(box.x + box.width / 2).toBeCloseTo(viewport.width / 2, 0);
    expect(box.y + box.height / 2).toBeCloseTo(viewport.height / 2, 0);
  }
  const overflows = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  expect(overflows).toBe(false);
  await page.screenshot({ path: testInfo.outputPath("form.png") });

  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();
});

test("a click on the dialog's edge padding keeps it open and keeps what was typed", async ({ page }) => {
  await registerAndConfirm(page, "events-padding");
  await createFamily(page, { familyName: "The Okafors", colorName: COLOR_NAMES.teal });

  const dialog = await openNewEvent(page);
  await dialog.getByLabel(EVENT_COPY.titleLabel).fill("Half typed");
  const box = await dialog.boundingBox();
  if (!box) throw new Error("the dialog has no box");
  // 6 px inside the left edge and 6 px below the top edge: both are padding, not the backdrop.
  await page.mouse.click(box.x + 6, box.y + box.height / 2);
  await page.mouse.click(box.x + box.width / 2, box.y + 6);
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel(EVENT_COPY.titleLabel)).toHaveValue("Half typed");
});

test("a drag that starts in the Title and ends on the backdrop keeps the dialog open and the text", async ({ page }) => {
  await registerAndConfirm(page, "events-drag");
  await createFamily(page, { familyName: "The Adeyemis", colorName: COLOR_NAMES.teal });

  const dialog = await openNewEvent(page);
  const title = dialog.getByLabel(EVENT_COPY.titleLabel);
  await title.fill("Half typed title");
  const inputBox = await title.boundingBox();
  const dialogBox = await dialog.boundingBox();
  if (!inputBox || !dialogBox) throw new Error("no box to drag from or to");
  // Press inside the input, then let go past the dialog's top edge: that point is the backdrop.
  await page.mouse.move(inputBox.x + 10, inputBox.y + inputBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(inputBox.x + 10, Math.max(2, dialogBox.y - 8));
  await page.mouse.up();
  await expect(dialog).toBeVisible();
  await expect(title).toHaveValue("Half typed title");
});

test("moving the start date a week ahead moves the end too, so the event saves", async ({ page }) => {
  await registerAndConfirm(page, "events-later");
  await createFamily(page, { familyName: "The Nguyens", colorName: COLOR_NAMES.purple });

  const dialog = await openNewEvent(page);
  await dialog.getByLabel(EVENT_COPY.titleLabel).fill("Next week");
  const start = await dialog.getByLabel(EVENT_COPY.startDateLabel).inputValue();
  const later = new Date(`${start}T00:00:00Z`);
  later.setUTCDate(later.getUTCDate() + 7);
  const laterKey = later.toISOString().slice(0, 10);
  await dialog.getByLabel(EVENT_COPY.startDateLabel).fill(laterKey);
  await expect(dialog.getByLabel(EVENT_COPY.endDateLabel)).toHaveValue(laterKey);
  await dialog.getByRole("button", { name: EVENT_COPY.save }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: /Next week/ })).toBeVisible();
});
