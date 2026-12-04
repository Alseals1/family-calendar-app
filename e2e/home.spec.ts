import { expect, test } from "@playwright/test";
import { APP_NAME, COLOR_NAMES, EVENT_COPY, HOME_COPY } from "../src/lib/copy";
import { createFamily } from "./helpers/family";
import { registerAndConfirm, TEST_NAME } from "./helpers/users";

test("a signed-out visit to the home page goes to /login", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page).toHaveTitle(APP_NAME);
});

for (const path of ["/login", "/register"]) {
  test(`${path} has no horizontal scroll`, async ({ page }) => {
    await page.goto(path);
    const fits = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(fits).toBe(true);
  });
}

// T16: the Home screen. Runs at 1280x800 and 390x844. The zone is fixed so "today" matches the browser's.
test.describe("signed in", () => {
  test.use({ timezoneId: "America/Chicago" });

  test("an event created for today appears on Home", async ({ page }) => {
    await registerAndConfirm(page, "home");
    await createFamily(page, { familyName: "The Homes", colorName: COLOR_NAMES.teal });
    await page.goto("/home");

    await expect(page.getByRole("heading", { level: 1, name: "Home" })).toBeVisible();
    const members = page.getByRole("region", { name: HOME_COPY.membersHeading });
    await expect(members.getByText(TEST_NAME)).toBeVisible();
    await expect(page.getByRole("heading", { name: HOME_COPY.emptyTitle })).toBeVisible();

    const title = `Home check ${Date.now()}`;
    // The empty state has a "New event" button too; the header's comes first in the page.
    await page.getByRole("button", { name: EVENT_COPY.newEventButton, exact: true }).first().click();
    const dialog = page.getByRole("dialog", { name: EVENT_COPY.createTitle });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel(EVENT_COPY.titleLabel).fill(title);
    // All day, so the clock cannot roll the event into tomorrow while the test runs.
    await dialog.getByLabel(EVENT_COPY.allDayLabel).check();
    await dialog.getByRole("button", { name: EVENT_COPY.save }).click();
    await expect(page.getByText(EVENT_COPY.created)).toBeVisible();
    await expect(dialog).toBeHidden();

    const today = page.getByRole("region", { name: HOME_COPY.todayHeading });
    const row = today.getByRole("button", { name: new RegExp(`^${title},`) });
    await expect(row).toBeVisible();
    await expect(page.getByRole("heading", { name: HOME_COPY.emptyTitle })).toBeHidden();

    await page.reload();
    await expect(page.getByRole("region", { name: HOME_COPY.todayHeading }).getByRole("button", { name: new RegExp(`^${title},`) })).toBeVisible();

    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(fits).toBe(true);
  });
});
