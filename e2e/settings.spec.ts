import { expect, test, type Page } from "@playwright/test";
import { weekdayLabels } from "../src/lib/calendar/labels";
import { VIEW_COOKIE } from "../src/lib/calendar/view";
import { AUTH_COPY, CALENDAR_COPY, COLOR_NAMES, DISPLAY_COPY, FAMILY_COPY, SETTINGS_COPY } from "../src/lib/copy";
import { createDisplayLink, revokeDisplayLink } from "./helpers/display";
import { createFamily } from "./helpers/family";
import { logIn, registerAndConfirm, TEST_PASSWORD } from "./helpers/users";

// T17: the Settings screen. Runs at 1280x800 and 390x844. Made-up data only.

const NEW_PASSWORD = "a-brand-new-passphrase";

async function newFamilyOnSettings(page: Page, tag: string, familyName = "The Settings Family") {
  const user = await registerAndConfirm(page, tag);
  await createFamily(page, { familyName, colorName: COLOR_NAMES.blue });
  await page.goto("/settings");
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  return user;
}

test("shows the email read-only and every section", async ({ page }) => {
  const { email } = await newFamilyOnSettings(page, "settings-view");
  await expect(page.getByText(email)).toBeVisible();
  for (const title of [
    SETTINGS_COPY.accountTitle,
    SETTINGS_COPY.profileTitle,
    SETTINGS_COPY.preferencesTitle,
    SETTINGS_COPY.familyTitle,
  ]) {
    await expect(page.getByRole("heading", { level: 2, name: title })).toBeVisible();
  }
  await expect(page.getByRole("button", { name: AUTH_COPY.logoutLabel })).toBeVisible();
});

test("the week start set to Monday puts Monday first in the month grid", async ({ page }) => {
  await newFamilyOnSettings(page, "settings-week");
  await expect(page.getByRole("radio", { name: SETTINGS_COPY.sunday })).toBeChecked();

  await page.getByRole("radio", { name: SETTINGS_COPY.monday }).check();
  await page.getByRole("button", { name: SETTINGS_COPY.preferencesSubmit }).click();
  await expect(page.getByText(SETTINGS_COPY.preferencesSavedToast)).toBeVisible();

  await page.goto("/calendar?view=month");
  const [first] = weekdayLabels(1);
  const sunday = weekdayLabels(0)[0];
  const firstHeader = await page.getByText(first, { exact: true }).first().boundingBox();
  const sundayHeader = await page.getByText(sunday, { exact: true }).first().boundingBox();
  expect(firstHeader && sundayHeader && firstHeader.x < sundayHeader.x).toBe(true);
  await expect(page.getByRole("button", { name: /^New event on /, exact: false }).first()).toHaveAccessibleName(
    /^New event on Monday,/,
  );

  await page.goto("/settings");
  await expect(page.getByRole("radio", { name: SETTINGS_COPY.monday })).toBeChecked();
});

test("rename the family and yourself, change the password, log out and log in again", async ({ page }) => {
  const { email } = await newFamilyOnSettings(page, "settings-account");

  await page.getByLabel(FAMILY_COPY.familyNameLabel).fill("The Renamed Family");
  await page.getByRole("button", { name: SETTINGS_COPY.familyNameSubmit }).click();
  await expect(page.getByText(SETTINGS_COPY.familyRenamedToast)).toBeVisible();

  await page.getByLabel(FAMILY_COPY.displayNameLabel, { exact: true }).fill("Pat Renamed");
  await page.getByRole("button", { name: SETTINGS_COPY.profileSubmit }).click();
  await expect(page.getByText(SETTINGS_COPY.profileSavedToast)).toBeVisible();

  await page.goto("/family");
  await expect(page.getByText("The Renamed Family")).toBeVisible();
  await expect(page.getByText("Pat Renamed")).toBeVisible();

  await page.goto("/settings");
  await page.getByLabel(AUTH_COPY.currentPasswordLabel).fill("not-my-password");
  await page.getByLabel(AUTH_COPY.newPasswordLabel, { exact: true }).fill(NEW_PASSWORD);
  await page.getByRole("button", { name: SETTINGS_COPY.changePasswordSubmit }).click();
  await expect(page.getByText(AUTH_COPY.currentPasswordWrong)).toBeVisible();

  // A failed submit clears the password fields, like the login form does.
  await page.getByLabel(AUTH_COPY.currentPasswordLabel).fill(TEST_PASSWORD);
  await page.getByLabel(AUTH_COPY.newPasswordLabel, { exact: true }).fill(NEW_PASSWORD);
  await page.getByRole("button", { name: SETTINGS_COPY.changePasswordSubmit }).click();
  await expect(page.getByText(SETTINGS_COPY.passwordChangedToast)).toBeVisible();
  // This session stays signed in.
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();

  await page.getByRole("button", { name: AUTH_COPY.logoutLabel }).click();
  await expect(page).toHaveURL(/\/login/);
  await page.goto("/settings");
  await expect(page).toHaveURL(/\/login/);

  await logIn(page, email, NEW_PASSWORD);
  await expect(page).toHaveURL(/\/calendar$/);
});

test("the default view opens on /calendar, even without the remembered view", async ({ page, context }) => {
  await newFamilyOnSettings(page, "settings-view-default");
  await page.getByLabel(SETTINGS_COPY.defaultViewLabel).selectOption("agenda");
  await page.getByRole("button", { name: SETTINGS_COPY.preferencesSubmit }).click();
  await expect(page.getByText(SETTINGS_COPY.preferencesSavedToast)).toBeVisible();

  const switcher = page.getByRole("navigation", { name: CALENDAR_COPY.viewSwitcherLabel });
  await page.goto("/calendar");
  await expect(switcher.getByRole("link", { name: CALENDAR_COPY.views.agenda })).toHaveAttribute("aria-current", "page");

  // A new browser has no remembered view: the profile default applies.
  const cookies = await context.cookies();
  await context.clearCookies();
  await context.addCookies(cookies.filter((cookie) => cookie.name !== VIEW_COOKIE));
  await page.goto("/calendar");
  await expect(switcher.getByRole("link", { name: CALENDAR_COPY.views.agenda })).toHaveAttribute("aria-current", "page");
});

test("create, list and revoke wall display links, at most 3 (T34)", async ({ page }) => {
  await newFamilyOnSettings(page, "settings-display");

  const link = await createDisplayLink(page, "Kitchen");
  expect(link).toMatch(/^http:\/\/localhost:\d+\/display\/[A-Za-z0-9_-]{43}$/);
  const kitchen = page.getByRole("listitem", { name: "Kitchen", exact: true });
  await expect(kitchen).toContainText(DISPLAY_COPY.lastSeen(DISPLAY_COPY.never));

  // The link is shown once: a reload has no trace of it.
  await page.reload();
  await expect(kitchen).toBeVisible();
  expect(await page.content()).not.toContain(link.split("/display/")[1]);

  await createDisplayLink(page, "Hall");
  await createDisplayLink(page, "Office");
  await expect(page.getByRole("button", { name: DISPLAY_COPY.create })).toBeDisabled();
  await expect(page.getByText(DISPLAY_COPY.limitHint)).toBeVisible();

  await revokeDisplayLink(page, "Hall");
  await expect(page.getByRole("button", { name: DISPLAY_COPY.create })).toBeEnabled();
  await expect(kitchen).toBeVisible();
});
