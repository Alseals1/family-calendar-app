import { expect, test, type Page } from "@playwright/test";
import { CALENDAR_COPY, COLOR_NAMES, EVENT_COPY, HOME_COPY, REPEAT_COPY, VISIBILITY_LABELS } from "../src/lib/copy";
import { addChildOnFamilyScreen } from "./helpers/children";
import { createEvent, openNewEvent, setVisibility } from "./helpers/events";
import { familyWithSpouse } from "./helpers/family";
import { TEST_NAME } from "./helpers/users";

// T15 / PRD §8: the privacy story with two people. A creates a Private, a Shared and two Family
// events; B (the other adult, in a second browser context) sees only what B may see in each scope.
// Runs at 1280x800 and 390x844. Made-up data only. The agenda view lists every event, so the phone
// month view's "+N more" cannot hide one.

test.use({ timezoneId: "America/Chicago" });
test.setTimeout(180_000);

const TITLES = { private: "Dentist", shared: "Date night", mia: "Swim lesson", unassigned: "Bins out" };

const event = (page: Page, title: string) => page.getByRole("button", { name: new RegExp(`^${title},`) });
const scopeButton = (page: Page, name: string) =>
  page.getByRole("group", { name: CALENDAR_COPY.scopeSwitcherLabel }).getByRole("button", { name, exact: true });
const chip = (page: Page, name: string) =>
  page.getByRole("group", { name: CALENDAR_COPY.memberFilterLabel }).getByRole("checkbox", { name });

async function pickScope(page: Page, name: string) {
  await scopeButton(page, name).click();
  await expect(scopeButton(page, name)).toHaveAttribute("aria-pressed", "true");
}

test("B sees only what the scopes allow, and an event made private disappears for B", { tag: ["@ac-7", "@ac-9", "@ac-10", "@ac-11", "@ac-12"] }, async ({ page, browser }, testInfo) => {
  const { spouse, spouseContext } = await familyWithSpouse(page, browser, testInfo, "Sam");
  try {
    // A adds Mia, then creates the events.
    await page.goto("/family");
    await addChildOnFamilyScreen(page, "Mia", COLOR_NAMES.green);
    // Two more children make five chips, wider than the phone column.
    await addChildOnFamilyScreen(page, "Leo", COLOR_NAMES.orange);
    await addChildOnFamilyScreen(page, "Zoe", COLOR_NAMES.purple);
    await page.goto("/calendar?view=agenda");
    await expect(scopeButton(page, CALENDAR_COPY.scopes.all)).toHaveAttribute("aria-pressed", "true");

    await createEvent(page, { title: TITLES.private, visibility: "private" });
    await createEvent(page, { title: TITLES.shared, visibility: "shared" });

    // In Family Calendar, a new event starts at Family visibility (AC 7).
    await pickScope(page, CALENDAR_COPY.scopes.family);
    await page.getByRole("button", { name: EVENT_COPY.newEventButton, exact: true }).click();
    const dialog = page.getByRole("dialog", { name: EVENT_COPY.createTitle });
    await expect(dialog.getByRole("radio", { name: VISIBILITY_LABELS.family })).toBeChecked();
    await dialog.getByRole("button", { name: EVENT_COPY.cancel }).click();
    await expect(dialog).toBeHidden();
    await createEvent(page, { title: TITLES.mia, visibility: "family", members: ["Mia"] });
    await createEvent(page, { title: TITLES.unassigned, visibility: "family" });
    await expect(event(page, TITLES.mia)).toBeVisible();

    // B: All visible shows Shared + both Family events, never the Private one.
    await spouse.goto("/calendar?view=agenda");
    await expect(scopeButton(spouse, CALENDAR_COPY.scopes.all)).toHaveAttribute("aria-pressed", "true");
    for (const title of [TITLES.shared, TITLES.mia, TITLES.unassigned]) await expect(event(spouse, title)).toBeVisible();
    await expect(event(spouse, TITLES.private)).toHaveCount(0);
    await expect(spouse.getByText(TITLES.private)).toHaveCount(0);

    // B: Family Calendar shows only the two Family events.
    await pickScope(spouse, CALENDAR_COPY.scopes.family);
    await expect(spouse).toHaveURL(/scope=family/);
    await expect(event(spouse, TITLES.mia)).toBeVisible();
    await expect(event(spouse, TITLES.unassigned)).toBeVisible();
    await expect(event(spouse, TITLES.shared)).toHaveCount(0);
    await expect(event(spouse, TITLES.private)).toHaveCount(0);

    // B: My Calendar shows none of A's events.
    await pickScope(spouse, CALENDAR_COPY.scopes.my);
    for (const title of Object.values(TITLES)) await expect(event(spouse, title)).toHaveCount(0);

    // B: filtering by Mia shows only Mia's event, and survives a switch to Month.
    await pickScope(spouse, CALENDAR_COPY.scopes.all);
    // The URL drives the checkbox, which catches up a moment after the click: click, then wait.
    await chip(spouse, "Mia").click({ force: true });
    await expect(chip(spouse, "Mia")).toBeChecked();
    await expect(spouse).toHaveURL(/members=/);
    await expect(event(spouse, TITLES.mia)).toBeVisible();
    await expect(event(spouse, TITLES.unassigned)).toHaveCount(0);
    await expect(event(spouse, TITLES.shared)).toHaveCount(0);
    // The chip row scrolls on its own: the page never scrolls sideways.
    expect(await spouse.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

    await spouse.getByRole("navigation", { name: CALENDAR_COPY.viewSwitcherLabel }).getByRole("link", { name: CALENDAR_COPY.views.month }).click();
    await expect(spouse).toHaveURL(/view=month/);
    await expect(spouse).toHaveURL(/members=/);
    await expect(chip(spouse, "Mia")).toBeChecked();
    await expect(event(spouse, TITLES.mia)).toBeVisible();
    await expect(event(spouse, TITLES.unassigned)).toHaveCount(0);

    await spouse.getByRole("button", { name: CALENDAR_COPY.showEveryone }).click();
    await expect(chip(spouse, "Mia")).not.toBeChecked();
    await expect(event(spouse, TITLES.unassigned)).toBeVisible();

    // A switches Shared -> Private: after a reload, B no longer sees it in any scope.
    await page.goto("/calendar?view=agenda");
    await setVisibility(page, TITLES.shared, "private");
    await spouse.goto("/calendar?view=agenda");
    await expect(event(spouse, TITLES.mia)).toBeVisible();
    for (const scope of [CALENDAR_COPY.scopes.all, CALENDAR_COPY.scopes.family, CALENDAR_COPY.scopes.my]) {
      await pickScope(spouse, scope);
      await expect(event(spouse, TITLES.shared)).toHaveCount(0);
      await expect(spouse.getByText(TITLES.shared)).toHaveCount(0);
    }
  } finally {
    await spouseContext.close();
  }
});

test("A's private weekly series, with a cancelled week, is invisible to B in every view and scope (T21)", async ({ page, browser }, testInfo) => {
  const { spouse, spouseContext } = await familyWithSpouse(page, browser, testInfo, "Sam");
  try {
    await page.goto("/calendar?view=agenda");
    const dialog = await openNewEvent(page);
    await dialog.getByLabel(EVENT_COPY.titleLabel).fill("Therapy");
    await dialog.getByLabel(EVENT_COPY.startTimeLabel).fill("10:00");
    await dialog.getByLabel(REPEAT_COPY.fieldLabel, { exact: true }).selectOption("weekly");
    await dialog.getByRole("radio", { name: VISIBILITY_LABELS.private }).check({ force: true });
    await dialog.getByRole("button", { name: EVENT_COPY.save }).click();
    await expect(dialog).toBeHidden();
    await createEvent(page, { title: "School run", visibility: "shared" });

    // A cancels week 2: it stays on A's calendar, labelled.
    await event(page, "Therapy").nth(1).click();
    await page.getByRole("dialog", { name: EVENT_COPY.detailsTitle }).getByRole("button", { name: EVENT_COPY.delete }).click();
    const choice = page.getByRole("dialog", { name: REPEAT_COPY.deleteScopeTitle });
    await choice.getByRole("button", { name: EVENT_COPY.delete }).click();
    await expect(page.getByRole("button", { name: /^Cancelled Therapy,/ })).toHaveCount(1);

    // B: no occurrence, no cancelled week, no title, in any scope or view.
    for (const view of ["agenda", "week", "month"]) {
      await spouse.goto(`/calendar?view=${view}`);
      for (const scope of [CALENDAR_COPY.scopes.all, CALENDAR_COPY.scopes.family, CALENDAR_COPY.scopes.my]) {
        await pickScope(spouse, scope);
        await expect(spouse.getByText("Therapy")).toHaveCount(0);
        await expect(spouse.getByRole("button", { name: /Therapy/ })).toHaveCount(0);
      }
    }
    await spouse.goto("/calendar?view=agenda");
    await expect(event(spouse, "School run")).toBeVisible();
    await spouse.goto("/home");
    await expect(spouse.getByText("Therapy")).toHaveCount(0);
  } finally {
    await spouseContext.close();
  }
});

// T26: Home and the Pulse bar follow the same privacy rule. A's private all-day event for Mia never
// reaches B's Home as a row or in a count; A's shared one does, in Mia's and A's columns.
test("B's Home shows no private event of A, and B's Pulse counts leave it out", async ({ page, browser }, testInfo) => {
  const { spouse, spouseContext } = await familyWithSpouse(page, browser, testInfo, "Sam");
  try {
    await page.goto("/family");
    await addChildOnFamilyScreen(page, "Mia", COLOR_NAMES.green);

    await page.goto("/home");
    for (const [title, visibility] of [["Hidden checkup", "private"], ["Swim lesson", "shared"]] as const) {
      const dialog = await openNewEvent(page);
      await dialog.getByLabel(EVENT_COPY.titleLabel).fill(title);
      await dialog.getByLabel(EVENT_COPY.allDayLabel).check();
      await dialog.getByRole("radio", { name: VISIBILITY_LABELS[visibility] }).check({ force: true });
      await dialog.getByRole("checkbox", { name: "Mia" }).check({ force: true });
      await dialog.getByRole("button", { name: EVENT_COPY.save }).click();
      await expect(dialog).toBeHidden();
    }
    const pulseOf = (p: Page) => p.getByRole("region", { name: HOME_COPY.membersHeading });
    // A sees both: one in A's column from the private event too, and Mia's count of 2.
    await expect(pulseOf(page).getByRole("button", { name: /^Mia, 2 events today/ })).toBeVisible();
    await expect(event(page, "Hidden checkup")).toBeVisible();

    await spouse.goto("/home");
    await expect(event(spouse, "Swim lesson")).toBeVisible();
    await expect(spouse.getByText("Hidden checkup")).toHaveCount(0);
    await expect(event(spouse, "Hidden checkup")).toHaveCount(0);
    // Mia's and A's counts are what B may see: the shared event only.
    await expect(pulseOf(spouse).getByRole("button", { name: /^Mia, 1 event today/ })).toBeVisible();
    await expect(pulseOf(spouse).getByRole("button", { name: new RegExp(`^${TEST_NAME}, 1 event today`) })).toBeVisible();
    await expect(pulseOf(spouse).getByRole("button", { name: /^Sam, you, 0 events today/ })).toBeVisible();
    await expect(spouse.getByRole("region", { name: /^Today/ })).toContainText(HOME_COPY.todayTitle(1));
  } finally {
    await spouseContext.close();
  }
});
