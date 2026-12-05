import { expect, test, type Page } from "@playwright/test";
import { CALENDAR_COPY, COLOR_NAMES, EVENT_COPY, VISIBILITY_LABELS } from "../src/lib/copy";
import { addChild } from "./helpers/children";
import { createEvent } from "./helpers/events";
import { createFamily, familyWithSpouse, newPeerContext } from "./helpers/family";
import { registerAndConfirm } from "./helpers/users";

// T18 / PRD §8: the acceptance criteria that no other spec proves in the browser. Each test is
// tagged with its criterion, and `npm run test:acceptance` runs every `@ac-` test. Runs at
// 1280x800 and 390x844. Made-up data only. The agenda view lists every event, so the phone
// month view's "+N more" cannot hide one.

test.use({ timezoneId: "America/Chicago" });
test.setTimeout(180_000);

const event = (page: Page, title: string) => page.getByRole("button", { name: new RegExp(`^${title},`) });
const scopeButton = (page: Page, name: string) =>
  page.getByRole("group", { name: CALENDAR_COPY.scopeSwitcherLabel }).getByRole("button", { name, exact: true });
const detailsDialog = (page: Page) => page.getByRole("dialog", { name: EVENT_COPY.detailsTitle });

async function pickScope(page: Page, name: string) {
  await scopeButton(page, name).click();
  await expect(scopeButton(page, name)).toHaveAttribute("aria-pressed", "true");
}

test("a personal event made in My Calendar shows there and starts Private", { tag: ["@ac-6"] }, async ({ page }) => {
  await registerAndConfirm(page, "ac6");
  await createFamily(page, { familyName: "The Personal Family", colorName: COLOR_NAMES.blue });
  await page.goto("/calendar?view=agenda");
  await pickScope(page, CALENDAR_COPY.scopes.my);

  await page.getByRole("button", { name: EVENT_COPY.newEventButton, exact: true }).click();
  const dialog = page.getByRole("dialog", { name: EVENT_COPY.createTitle });
  await expect(dialog.getByRole("radio", { name: VISIBILITY_LABELS.private })).toBeChecked();
  await dialog.getByLabel(EVENT_COPY.titleLabel).fill("Haircut");
  await dialog.getByRole("button", { name: EVENT_COPY.save }).click();
  await expect(dialog).toBeHidden();

  await expect(event(page, "Haircut")).toBeVisible();
  await event(page, "Haircut").click();
  await expect(detailsDialog(page).getByText(VISIBILITY_LABELS.private)).toBeVisible();
});

test("an adult adds a child to an event and removes them again", { tag: ["@ac-8"] }, async ({ page }) => {
  const adult = await registerAndConfirm(page, "ac8");
  await createFamily(page, { familyName: "The Assign Family", colorName: COLOR_NAMES.purple });
  const miaId = await addChild(adult, { name: "Mia", color: "#16a34a" });
  await page.goto("/calendar?view=agenda");
  await createEvent(page, { title: "Recital" });

  const details = detailsDialog(page);
  const edit = page.getByRole("dialog", { name: EVENT_COPY.editTitle });
  const assigned = details.getByRole("listitem").filter({ hasText: "Mia" });

  // Edit 1: add Mia. The details list her, and the calendar shows the event under her filter.
  await event(page, "Recital").click();
  await expect(details.getByText(EVENT_COPY.noMembers)).toBeVisible();
  await details.getByRole("button", { name: EVENT_COPY.edit }).click();
  await edit.getByRole("checkbox", { name: "Mia" }).check({ force: true });
  await edit.getByRole("button", { name: EVENT_COPY.save }).click();
  await expect(edit).toBeHidden();
  await expect(assigned).toBeVisible();
  await details.getByRole("button", { name: EVENT_COPY.close, exact: true }).first().click();
  await expect(details).toBeHidden();
  await page.goto(`/calendar?view=agenda&members=${miaId}`);
  await expect(event(page, "Recital")).toBeVisible();

  // Edit 2: remove Mia. The details show no members, and her filter no longer finds the event.
  await page.goto("/calendar?view=agenda");
  await event(page, "Recital").click();
  await details.getByRole("button", { name: EVENT_COPY.edit }).click();
  await edit.getByRole("checkbox", { name: "Mia" }).uncheck({ force: true });
  await edit.getByRole("button", { name: EVENT_COPY.save }).click();
  await expect(edit).toBeHidden();
  await expect(details.getByText(EVENT_COPY.noMembers)).toBeVisible();
  await expect(assigned).toHaveCount(0);
  await details.getByRole("button", { name: EVENT_COPY.close, exact: true }).first().click();
  await expect(details).toBeHidden();
  await page.goto(`/calendar?view=agenda&members=${miaId}`);
  await expect(event(page, "Recital")).toHaveCount(0);
});

test("B opens A's Shared event and can read it but not change it", { tag: ["@ac-10"] }, async ({ page, browser }, testInfo) => {
  const { spouse, spouseContext } = await familyWithSpouse(page, browser, testInfo, "Sam");
  try {
    await page.goto("/calendar?view=agenda");
    await page.getByRole("button", { name: EVENT_COPY.newEventButton, exact: true }).click();
    const form = page.getByRole("dialog", { name: EVENT_COPY.createTitle });
    await form.getByLabel(EVENT_COPY.titleLabel).fill("Date night");
    await form.getByLabel(EVENT_COPY.locationLabel).fill("The corner bistro");
    await form.getByRole("radio", { name: VISIBILITY_LABELS.shared }).check({ force: true });
    await form.getByRole("button", { name: EVENT_COPY.save }).click();
    await expect(form).toBeHidden();

    await spouse.goto("/calendar?view=agenda");
    await event(spouse, "Date night").click();
    const details = detailsDialog(spouse);
    await expect(details.getByText("Date night")).toBeVisible();
    await expect(details.getByText("The corner bistro")).toBeVisible();
    await expect(details.getByText(VISIBILITY_LABELS.shared)).toBeVisible();
    await expect(details.getByRole("button", { name: EVENT_COPY.edit })).toHaveCount(0);
    await expect(details.getByRole("button", { name: EVENT_COPY.delete })).toHaveCount(0);
  } finally {
    await spouseContext.close();
  }
});

test("an adult in another family sees none of A's events in any scope or view", { tag: ["@ac-15"] }, async ({ page, browser }, testInfo) => {
  const titles = { private: "Dentist", shared: "Date night", family: "Bins out" };
  const { spouse, spouseContext } = await familyWithSpouse(page, browser, testInfo, "Sam");
  const strangerContext = await newPeerContext(browser, testInfo);
  try {
    await page.goto("/calendar?view=agenda");
    await createEvent(page, { title: titles.private, visibility: "private" });
    await createEvent(page, { title: titles.shared, visibility: "shared" });
    await createEvent(page, { title: titles.family, visibility: "family" });
    // Control: the spouse sees the Shared and Family events, so an empty result for C means something.
    await spouse.goto("/calendar?view=agenda");
    await expect(event(spouse, titles.shared)).toBeVisible();
    await expect(event(spouse, titles.family)).toBeVisible();

    // C is an adult in a different family.
    const stranger = await strangerContext.newPage();
    await registerAndConfirm(stranger, "ac15-stranger");
    await createFamily(stranger, { familyName: "The Other Family", colorName: COLOR_NAMES.teal });
    await createEvent(stranger, { title: "C's own event", visibility: "family" });

    for (const view of ["agenda", "month"]) {
      for (const scope of ["all", "my", "family"]) {
        await stranger.goto(`/calendar?view=${view}&scope=${scope}`);
        await expect(stranger.getByRole("heading", { level: 1 })).toBeVisible();
        for (const title of Object.values(titles)) {
          await expect(stranger.getByText(title), `${title} in ${view}/${scope}`).toHaveCount(0);
        }
      }
    }
    // The page does show C's own event, so the empty result is not a blank screen.
    await stranger.goto("/calendar?view=agenda");
    await expect(event(stranger, "C's own event")).toBeVisible();
  } finally {
    await strangerContext.close();
    await spouseContext.close();
  }
});
