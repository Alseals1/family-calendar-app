import { expect, test, type Page } from "@playwright/test";
import { COLOR_NAMES, INVITE_COPY, REMINDER_COPY } from "../src/lib/copy";
import { createFamily, inviteFromNewFamily, newPeerContext, registerFromLink } from "./helpers/family";
import { fakePush } from "./helpers/reminders";
import { registerAndConfirm, uniqueEmail } from "./helpers/users";

// T24 (#79): the Reminders section of Settings, at 1280x800 and 390x844. The push subscription is
// faked (see helpers/reminders.ts); reminders-push.spec.ts shows a real notification. Made-up data only.

const { device, modes } = REMINDER_COPY;
const section = (page: Page) => page.getByRole("region", { name: REMINDER_COPY.title });
const choice = (page: Page, mode: keyof typeof modes) => section(page).getByRole("radio", { name: modes[mode].label });

async function openSettings(page: Page) {
  await page.goto("/settings");
  await expect(section(page)).toBeVisible();
}

async function save(page: Page) {
  await section(page).getByRole("button", { name: REMINDER_COPY.submit }).click();
  await expect(page.getByText(REMINDER_COPY.savedToast)).toBeVisible();
}

test("each choice is saved and comes back after a reload", async ({ page }) => {
  await registerAndConfirm(page, "reminders-modes");
  await createFamily(page, { familyName: "The Reminder Family", colorName: COLOR_NAMES.blue });
  await openSettings(page);
  await expect(choice(page, "off")).toBeChecked();
  await expect(section(page).getByRole("combobox")).toHaveCount(0);

  await choice(page, "each").check();
  await section(page).getByLabel(REMINDER_COPY.leadLabel).selectOption({ label: "1 day before" });
  await section(page).getByLabel(REMINDER_COPY.allDayHourLabel).selectOption({ label: "9 AM" });
  await save(page);
  await page.reload();
  await expect(choice(page, "each")).toBeChecked();
  await expect(section(page).getByLabel(REMINDER_COPY.leadLabel)).toHaveValue("1440");
  await expect(section(page).getByLabel(REMINDER_COPY.allDayHourLabel)).toHaveValue("9");

  await choice(page, "digest").check();
  await expect(section(page).getByLabel(REMINDER_COPY.leadLabel)).toHaveCount(0);
  await section(page).getByLabel(REMINDER_COPY.digestHourLabel).selectOption({ label: "6 AM" });
  await save(page);
  await page.reload();
  await expect(choice(page, "digest")).toBeChecked();
  await expect(section(page).getByLabel(REMINDER_COPY.digestHourLabel)).toHaveValue("6");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await choice(page, "off").check();
  await save(page);
  await page.reload();
  await expect(choice(page, "off")).toBeChecked();
});

test("one adult's choice does not change or show to the other", async ({ page, browser }, testInfo) => {
  const email = uniqueEmail("reminders-b");
  const link = await inviteFromNewFamily(page, email);
  await openSettings(page);
  await choice(page, "digest").check();
  await save(page);

  const peer = await newPeerContext(browser, testInfo);
  const spouse = await peer.newPage();
  await registerFromLink(spouse, link, email);
  await spouse.getByRole("button", { name: INVITE_COPY.acceptSubmit }).click();
  await expect(spouse.getByText(INVITE_COPY.acceptedToast)).toBeVisible();
  await openSettings(spouse);
  await expect(choice(spouse, "off")).toBeChecked();
  await choice(spouse, "each").check();
  await save(spouse);
  await peer.close();

  await page.reload();
  await expect(choice(page, "digest")).toBeChecked();
});

test("reminders turn on and off for this device, and stay on after a reload", async ({ page }) => {
  await fakePush(page, { permission: "default" });
  await registerAndConfirm(page, "reminders-device");
  await createFamily(page, { familyName: "The Device Family", colorName: COLOR_NAMES.teal });
  await openSettings(page);
  await expect(section(page).getByText(device.off)).toBeVisible();

  await section(page).getByRole("button", { name: device.turnOn }).click();
  await expect(section(page).getByText(device.on)).toBeVisible();
  await expect(section(page).getByRole("button", { name: device.turnOff })).toBeFocused();
  await page.reload();
  await expect(section(page).getByText(device.on)).toBeVisible();

  await section(page).getByRole("button", { name: device.turnOff }).click();
  await expect(section(page).getByText(device.off)).toBeVisible();
  await page.reload();
  await expect(section(page).getByText(device.off)).toBeVisible();
});

test("blocked notifications are explained, with no button to press", async ({ page }) => {
  await fakePush(page, { permission: "denied" });
  await registerAndConfirm(page, "reminders-blocked");
  await createFamily(page, { familyName: "The Blocked Family", colorName: COLOR_NAMES.pink });
  await openSettings(page);
  await expect(section(page).getByText(device.blocked)).toBeVisible();
  await expect(section(page).getByRole("button", { name: device.turnOn })).toHaveCount(0);
});
