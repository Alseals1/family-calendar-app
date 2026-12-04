import { expect, test, type Page } from "@playwright/test";
import { COLOR_NAMES, FAMILY_COPY, MEMBER_ERRORS } from "../src/lib/copy";
import { createFamily, familyWithSpouse } from "./helpers/family";
import { registerAndConfirm, TEST_NAME } from "./helpers/users";

// T09: adults on the Family screen. Change your own color; the owner removes the other adult;
// any adult leaves (D-05); the owner leaving hands the family over, the last adult leaving
// deletes it (D-15). Two browser contexts, one per adult. Made-up data only.

const SPOUSE_NAME = "Sam Spouse";

function adultRow(page: Page, name: string) {
  return page.getByRole("listitem").filter({ hasText: name });
}

async function ownerAlone(page: Page) {
  await registerAndConfirm(page, "members");
  await createFamily(page, { familyName: "The Members Family", colorName: COLOR_NAMES.blue });
  await page.goto("/family");
}

test("an adult changes their own color", async ({ page }) => {
  await ownerAlone(page);
  const me = adultRow(page, TEST_NAME);
  await expect(me.locator("[data-avatar]")).toHaveCSS("background-color", "rgb(37, 99, 235)");
  await expect(me.getByRole("button", { name: FAMILY_COPY.removeAdult })).toHaveCount(0);

  await me.getByRole("button", { name: FAMILY_COPY.changeColor }).click();
  await me.getByRole("radio", { name: COLOR_NAMES.purple }).check({ force: true });
  await me.getByRole("button", { name: FAMILY_COPY.saveColor }).click();
  await expect(page.getByText(FAMILY_COPY.colorSavedToast)).toBeVisible();
  await expect(adultRow(page, TEST_NAME).locator("[data-avatar]")).toHaveCSS("background-color", "rgb(147, 51, 234)");

  await page.reload();
  await expect(adultRow(page, TEST_NAME).locator("[data-avatar]")).toHaveCSS("background-color", "rgb(147, 51, 234)");
  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(fits).toBe(true);
});

test("the owner removes the spouse, whose next page load lands on onboarding", async ({ page, browser }, testInfo) => {
  const { spouse, spouseContext } = await familyWithSpouse(page, browser, testInfo, SPOUSE_NAME);
  try {
    await page.goto("/family");
    // Only the owner sees Remove, and only on the other adult's row.
    await expect(adultRow(page, TEST_NAME).getByRole("button", { name: FAMILY_COPY.removeAdult })).toHaveCount(0);
    await spouse.goto("/family");
    await expect(spouse.getByRole("button", { name: FAMILY_COPY.removeAdult })).toHaveCount(0);
    await expect(spouse.getByRole("button", { name: FAMILY_COPY.leaveFamily })).toBeVisible();

    const row = adultRow(page, SPOUSE_NAME);
    await row.getByRole("button", { name: FAMILY_COPY.removeAdult }).click();
    await expect(page.getByText(FAMILY_COPY.removeAdultPrompt)).toBeVisible();
    await row.getByRole("button", { name: FAMILY_COPY.confirmRemove }).click();
    await expect(page.getByText(FAMILY_COPY.adultRemovedToast)).toBeVisible();
    await expect(adultRow(page, SPOUSE_NAME)).toHaveCount(0);

    await spouse.reload();
    await expect(spouse).toHaveURL(/\/onboarding$/);
    await page.reload();
    await expect(adultRow(page, SPOUSE_NAME)).toHaveCount(0);
  } finally {
    await spouseContext.close();
  }
});

test("the spouse leaves and is taken to onboarding at once", async ({ page, browser }, testInfo) => {
  const { spouse, spouseContext } = await familyWithSpouse(page, browser, testInfo, SPOUSE_NAME);
  try {
    await spouse.goto("/family");
    await spouse.getByRole("button", { name: FAMILY_COPY.leaveFamily }).click();
    await expect(spouse.getByText(FAMILY_COPY.leaveConfirm.member)).toBeVisible();
    await spouse.getByRole("button", { name: FAMILY_COPY.confirmLeave }).click();
    await expect(spouse).toHaveURL(/\/onboarding$/);

    await page.goto("/family");
    await expect(adultRow(page, SPOUSE_NAME)).toHaveCount(0);
    await expect(adultRow(page, TEST_NAME)).toContainText(FAMILY_COPY.ownerLabel);
  } finally {
    await spouseContext.close();
  }
});

test("the owner leaves while the spouse stays, and the spouse becomes the owner", async ({ page, browser }, testInfo) => {
  const { spouse, spouseContext } = await familyWithSpouse(page, browser, testInfo, SPOUSE_NAME);
  try {
    await page.goto("/family");
    await page.getByRole("button", { name: FAMILY_COPY.leaveFamily }).click();
    await expect(page.getByText(FAMILY_COPY.leaveConfirm.handover(SPOUSE_NAME))).toBeVisible();
    await page.getByRole("button", { name: FAMILY_COPY.confirmLeave }).click();
    await expect(page).toHaveURL(/\/onboarding$/);

    await spouse.goto("/family");
    await expect(adultRow(spouse, SPOUSE_NAME)).toContainText(FAMILY_COPY.ownerLabel);
    await expect(adultRow(spouse, TEST_NAME)).toHaveCount(0);
  } finally {
    await spouseContext.close();
  }
});

test("a stale handover confirm cannot delete the family after the spouse has left", async ({ page, browser }, testInfo) => {
  const { spouse, spouseContext } = await familyWithSpouse(page, browser, testInfo, SPOUSE_NAME);
  try {
    // The owner opens Leave family while the spouse is still in the family: the handover text.
    await page.goto("/family");
    await page.getByRole("button", { name: FAMILY_COPY.leaveFamily }).click();
    await expect(page.getByText(FAMILY_COPY.leaveConfirm.handover(SPOUSE_NAME))).toBeVisible();

    // The spouse leaves. The owner's page is not refreshed.
    await spouse.goto("/family");
    await spouse.getByRole("button", { name: FAMILY_COPY.leaveFamily }).click();
    await spouse.getByRole("button", { name: FAMILY_COPY.confirmLeave }).click();
    await expect(spouse).toHaveURL(/\/onboarding$/);

    // The stale confirm deletes nothing and asks the owner to look again.
    await page.getByRole("button", { name: FAMILY_COPY.confirmLeave }).click();
    await expect(page.getByText(MEMBER_ERRORS.leave_case_changed)).toBeVisible();
    await expect(page).toHaveURL(/\/family$/);

    // After a reload the family is still there, and the confirm now says "last adult".
    await page.reload();
    await expect(page).toHaveURL(/\/family$/);
    await page.getByRole("button", { name: FAMILY_COPY.leaveFamily }).click();
    await expect(page.getByText(FAMILY_COPY.leaveConfirm.last)).toBeVisible();
  } finally {
    await spouseContext.close();
  }
});

test("the only adult leaving deletes the family, and says so first", async ({ page }) => {
  await ownerAlone(page);
  await page.getByRole("button", { name: FAMILY_COPY.addChild }).click();
  await page.getByLabel(FAMILY_COPY.childNameLabel).fill("Mia");
  await page.getByRole("button", { name: FAMILY_COPY.addChildSubmit }).click();
  await expect(page.getByRole("listitem", { name: "Mia", exact: true })).toBeVisible();

  await page.getByRole("button", { name: FAMILY_COPY.leaveFamily }).click();
  await expect(page.getByText(FAMILY_COPY.leaveConfirm.last)).toBeVisible();
  await page.getByRole("button", { name: FAMILY_COPY.confirmLeave }).click();
  await expect(page).toHaveURL(/\/onboarding$/);

  await page.goto("/family");
  await expect(page).toHaveURL(/\/onboarding$/);
});
