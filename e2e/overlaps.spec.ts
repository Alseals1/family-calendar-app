import { expect, test, type Page } from "@playwright/test";
import { COLOR_NAMES, EVENT_COPY, OVERLAP_COPY } from "../src/lib/copy";
import { expectNoA11yViolations } from "./helpers/axe";
import { addChildOnFamilyScreen } from "./helpers/children";
import { createEvent } from "./helpers/events";
import { createFamily, familyWithSpouse } from "./helpers/family";
import { registerAndConfirm } from "./helpers/users";

// T22 / D-25: the overlap warning in Home, the week and the agenda. Runs at 1280x800 and 390x844.
// The warning shows when two events the viewer can see overlap and share a person, and it never
// names an event the viewer cannot see. Made-up data only.

test.use({ timezoneId: "America/Chicago" });
test.setTimeout(180_000);

const VIEWS = ["/home", "/calendar?view=week", "/calendar?view=agenda"] as const;

const notice = (page: Page) => page.getByRole("region", { name: OVERLAP_COPY.regionLabel });

test("a shared child's two overlapping events show a warning that can be opened, dismissed and returns on reload", async ({ page }) => {
  await registerAndConfirm(page, "overlap");
  await createFamily(page, { familyName: "The Overlap Family", colorName: COLOR_NAMES.blue });
  await page.goto("/family");
  await addChildOnFamilyScreen(page, "Kai", COLOR_NAMES.green);
  await page.goto("/calendar?view=agenda");
  await createEvent(page, { title: "Swim lesson", visibility: "shared", members: ["Kai"], start: "15:00", end: "16:00" });
  await createEvent(page, { title: "Art class", visibility: "shared", members: ["Kai"], start: "15:30", end: "16:30" });

  for (const view of VIEWS) {
    await page.goto(view);
    await expect(notice(page)).toBeVisible();
    await expect(notice(page).getByRole("button", { name: "Swim lesson", exact: true })).toBeVisible();
    await expect(notice(page).getByRole("button", { name: "Art class", exact: true })).toBeVisible();
    await expect(notice(page)).toContainText("Kai");
  }

  // A title opens the existing details dialog.
  await page.goto("/home");
  await notice(page).getByRole("button", { name: "Art class", exact: true }).click();
  const details = page.getByRole("dialog", { name: EVENT_COPY.detailsTitle });
  await expect(details).toBeVisible();
  await expect(details.getByText("Art class")).toBeVisible();
  await details.getByRole("button", { name: EVENT_COPY.close, exact: true }).first().click();
  await expect(details).toBeHidden();

  // The notice passes axe in the light and the dark palette.
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await expect(notice(page)).toBeVisible();
    await expectNoA11yViolations(page, `Home with the overlap notice, ${colorScheme}`);
  }

  // Dismiss hides it for now; nothing is stored, so a reload brings it back.
  await notice(page).getByRole("button", { name: /^Dismiss/ }).click();
  await expect(notice(page)).toHaveCount(0);
  await page.reload();
  await expect(notice(page)).toBeVisible();
});

test("two events for different children do not show a warning", async ({ page }) => {
  await registerAndConfirm(page, "overlap-two-kids");
  await createFamily(page, { familyName: "The Two Kids Family", colorName: COLOR_NAMES.blue });
  await page.goto("/family");
  await addChildOnFamilyScreen(page, "Kai", COLOR_NAMES.green);
  await addChildOnFamilyScreen(page, "Remy", COLOR_NAMES.orange);
  await page.goto("/calendar?view=agenda");
  await createEvent(page, { title: "Swim lesson", visibility: "shared", members: ["Kai"], start: "15:00", end: "16:00" });
  await createEvent(page, { title: "Art class", visibility: "shared", members: ["Remy"], start: "15:30", end: "16:30" });
  for (const view of VIEWS) {
    await page.goto(view);
    await expect(page.getByRole("button", { name: /^Art class,/ })).toBeVisible();
    await expect(notice(page)).toHaveCount(0);
  }
});

test("B gets no warning, and no trace of A's private event, when B's event overlaps it", async ({ page, browser }, testInfo) => {
  const { spouse, spouseContext } = await familyWithSpouse(page, browser, testInfo, "Sam");
  try {
    await page.goto("/family");
    await addChildOnFamilyScreen(page, "Kai", COLOR_NAMES.green);
    await page.goto("/calendar?view=agenda");
    await createEvent(page, { title: "Secret A", visibility: "private", members: ["Kai"], start: "15:00", end: "16:00" });

    await spouse.goto("/calendar?view=agenda");
    await createEvent(spouse, { title: "B event", visibility: "shared", members: ["Kai"], start: "15:30", end: "16:30" });

    // B: no warning on any view, and A's title is nowhere on the page.
    for (const view of VIEWS) {
      await spouse.goto(view);
      await expect(spouse.getByRole("button", { name: /^B event,/ })).toBeVisible();
      await expect(notice(spouse)).toHaveCount(0);
      await expect(spouse.getByText("Secret A")).toHaveCount(0);
    }

    // A can see both, so A gets the warning.
    await page.goto("/home");
    await expect(notice(page)).toBeVisible();
    await expect(notice(page).getByRole("button", { name: "Secret A", exact: true })).toBeVisible();
    await expect(notice(page).getByRole("button", { name: "B event", exact: true })).toBeVisible();
  } finally {
    await spouseContext.close();
  }
});
