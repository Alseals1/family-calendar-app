import { randomBytes } from "node:crypto";
import { test, expect, type Page } from "@playwright/test";
import {
  APP_NAME,
  AUTH_COPY,
  CALENDAR_COPY,
  COLOR_NAMES,
  DISPLAY_COPY,
  EVENT_COPY,
  FAMILY_COPY,
  INVITE_COPY,
  REMINDER_COPY,
  REPEAT_COPY,
  VISIBILITY_LABELS,
} from "../src/lib/copy";
import { expectNoA11yViolations } from "./helpers/axe";
import { addChild } from "./helpers/children";
import { createDisplayLink } from "./helpers/display";
import { createEvent, openNewEvent } from "./helpers/events";
import { createFamily } from "./helpers/family";
import { recoveryPathFor } from "./helpers/mailpit";
import { fakePush } from "./helpers/reminders";
import { registerAndConfirm } from "./helpers/users";

// T18 / NFR-4: axe, with WCAG 2.2 A and AA rules and zero violations allowed, on every screen and
// dialog, at 1280x800 and 390x844. Each state is a `test.step`; the scans are soft, so one run
// lists every failing state. Reduced motion keeps a scan from catching a dialog mid-transition.
// Made-up data only.

test.use({ timezoneId: "America/Chicago", reducedMotion: "reduce" });
test.setTimeout(240_000);

const event = (page: Page, title: string) => page.getByRole("button", { name: new RegExp(`^${title},`) });

async function scan(page: Page, label: string) {
  await test.step(`axe: ${label}`, () => expectNoA11yViolations(page, label));
}

test("guest screens and invitation pages have no axe violations", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { level: 1, name: AUTH_COPY.loginTitle })).toBeVisible();
  await scan(page, "/login");

  await page.getByRole("button", { name: AUTH_COPY.loginSubmit }).click();
  await expect(page.getByText(AUTH_COPY.emailInvalid)).toBeVisible();
  await scan(page, "/login with validation errors");

  await page.goto("/register");
  await expect(page.getByRole("heading", { level: 1, name: AUTH_COPY.registerTitle })).toBeVisible();
  await scan(page, "/register");

  await page.getByRole("button", { name: AUTH_COPY.registerSubmit }).click();
  await expect(page.getByText(AUTH_COPY.emailInvalid)).toBeVisible();
  await scan(page, "/register with validation errors");

  await page.goto("/forgot-password");
  await expect(page.getByRole("heading", { level: 1, name: AUTH_COPY.forgotPasswordTitle })).toBeVisible();
  await scan(page, "/forgot-password");

  await page.goto(`/invite/${randomBytes(32).toString("hex")}`);
  await expect(page.getByRole("heading", { level: 1, name: INVITE_COPY.landingHeading })).toBeVisible();
  await scan(page, "/invite/<token> as a guest");

  await page.goto("/invite/not-a-token");
  await expect(page.getByText(INVITE_COPY.invalidLink)).toBeVisible();
  await scan(page, "/invite/<bad token>");
});

test("onboarding and the reset-password page have no axe violations", async ({ page }) => {
  const { email } = await registerAndConfirm(page, "a11y-onboarding");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await scan(page, "/onboarding");

  await page.getByRole("button", { name: AUTH_COPY.logoutLabel }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/forgot-password");
  await page.getByLabel(AUTH_COPY.emailLabel).fill(email);
  await page.getByRole("button", { name: AUTH_COPY.forgotPasswordSubmit }).click();
  await expect(page.getByRole("heading", { name: AUTH_COPY.checkEmailTitle })).toBeVisible();
  await scan(page, "/forgot-password after sending");

  await page.goto(await recoveryPathFor(email));
  await expect(page).toHaveURL(/\/reset-password$/);
  await expect(page.getByLabel(AUTH_COPY.newPasswordLabel)).toBeVisible();
  await scan(page, "/reset-password");
});

// WCAG 2.4.2 (page titled). The reset request sets a cookie, so Next re-renders the route. With
// streaming metadata that re-render removed <title> for good in a fraction of the runs, which made
// the axe `document-title` scan fail at random. A drop is rare per submit, so submit several times
// and watch every DOM change, not only the final state.
test("the page title survives the reset request", async ({ page }) => {
  const { email } = await registerAndConfirm(page, "a11y-title");
  await page.getByRole("button", { name: AUTH_COPY.logoutLabel }).click();
  await expect(page).toHaveURL(/\/login$/);

  for (let round = 1; round <= 8; round++) {
    await page.goto("/forgot-password");
    await page.evaluate(() => {
      const watched = window as unknown as { __minTitles: number };
      watched.__minTitles = document.querySelectorAll("title").length;
      new MutationObserver(() => {
        watched.__minTitles = Math.min(watched.__minTitles, document.querySelectorAll("title").length);
      }).observe(document.documentElement, { childList: true, subtree: true });
    });
    await page.getByLabel(AUTH_COPY.emailLabel).fill(email);
    await page.getByRole("button", { name: AUTH_COPY.forgotPasswordSubmit }).click();
    await expect(page.getByRole("heading", { name: AUTH_COPY.checkEmailTitle })).toBeVisible();
    expect(
      await page.evaluate(() => (window as unknown as { __minTitles: number }).__minTitles),
      `<title> count never dropped below 1 (round ${round})`,
    ).toBe(1);
    await expect(page).toHaveTitle(APP_NAME);
  }
});

test("the wall display and its unavailable page have no axe violations", async ({ page }) => {
  const adult = await registerAndConfirm(page, "a11y-display");
  await createFamily(page, { familyName: "The Axe Display", colorName: COLOR_NAMES.blue });
  await addChild(adult, { name: "Mia", color: "#16a34a" });
  await addChild(adult, { name: "Leo", color: "#ea580c" });
  await page.goto("/calendar?view=agenda");
  await createEvent(page, { title: "Swim lesson", visibility: "family", members: ["Mia"] });
  await createEvent(page, { title: "Piano", visibility: "family", members: ["Leo"] });
  await createEvent(page, { title: "Bins out", visibility: "family" });
  const link = await createDisplayLink(page, "Kitchen");
  await scan(page, "/settings with a display link");

  await page.goto(link);
  await expect(page.getByText("Swim lesson")).toBeVisible();
  await scan(page, "/display/<token>");
  await page.getByRole("button", { name: /^Mia,/ }).click();
  await expect(page.getByRole("button", { name: DISPLAY_COPY.showAll })).toBeVisible();
  await scan(page, "/display/<token> with a person highlighted");

  await page.goto("/display/not-a-token");
  await expect(page.getByText(DISPLAY_COPY.unavailable)).toBeVisible();
  await scan(page, "/display/<bad token>");
});

test("the calendar and its event dialogs have no axe violations", async ({ page }) => {
  const adult = await registerAndConfirm(page, "a11y-calendar");
  await createFamily(page, { familyName: "The Axe Family", colorName: COLOR_NAMES.blue });
  // Several D-13 colors, so every member color is checked as it is drawn.
  await addChild(adult, { name: "Mia", color: "#16a34a" });
  await addChild(adult, { name: "Leo", color: "#ea580c" });
  await addChild(adult, { name: "Zoe", color: "#ca8a04" });
  await addChild(adult, { name: "Ava", color: "#db2777" });
  await page.goto("/calendar?view=agenda");
  await createEvent(page, { title: "Dentist", visibility: "private" });
  await createEvent(page, { title: "Date night", visibility: "shared", members: ["Leo"] });
  await createEvent(page, { title: "Swim lesson", visibility: "family", members: ["Mia", "Zoe"] });
  await createEvent(page, { title: "Recital", visibility: "family", members: ["Ava"] });
  // Family event with no member: the gray one.
  await createEvent(page, { title: "Bins out", visibility: "family" });

  const filter = page
    .getByRole("group", { name: CALENDAR_COPY.memberFilterLabel })
    .getByRole("checkbox", { name: "Mia" });
  await filter.click({ force: true });
  await expect(filter).toBeChecked();
  await scan(page, "/calendar agenda with the member filter on");
  await page.getByRole("button", { name: CALENDAR_COPY.showEveryone }).click();
  await expect(filter).not.toBeChecked();
  await scan(page, "/calendar agenda");

  for (const view of ["month", "week"]) {
    await page.goto(`/calendar?view=${view}`);
    await expect(page.getByRole("heading", { level: 2 }).first()).toBeVisible();
    await scan(page, `/calendar ${view}`);
  }

  await page.goto("/calendar?view=agenda");
  await page.getByRole("button", { name: EVENT_COPY.newEventButton, exact: true }).click();
  const form = page.getByRole("dialog", { name: EVENT_COPY.createTitle });
  await expect(form).toBeVisible();
  await scan(page, "new event form");
  await form.getByRole("button", { name: EVENT_COPY.save }).click();
  await expect(form.getByText(EVENT_COPY.titleRequired)).toBeVisible();
  await scan(page, "new event form with validation errors");
  await form.getByRole("button", { name: EVENT_COPY.cancel }).click();
  await expect(form).toBeHidden();

  await event(page, "Swim lesson").click();
  const details = page.getByRole("dialog", { name: EVENT_COPY.detailsTitle });
  await expect(details).toBeVisible();
  await scan(page, "event details");

  await details.getByRole("button", { name: EVENT_COPY.edit }).click();
  const edit = page.getByRole("dialog", { name: EVENT_COPY.editTitle });
  await expect(edit.getByRole("radio", { name: VISIBILITY_LABELS.family })).toBeChecked();
  await scan(page, "edit event form");
  await edit.getByRole("button", { name: EVENT_COPY.cancel }).click();
  await expect(edit).toBeHidden();

  await details.getByRole("button", { name: EVENT_COPY.delete }).click();
  const confirm = page.getByRole("dialog", { name: EVENT_COPY.deleteConfirmTitle });
  await expect(confirm).toBeVisible();
  await scan(page, "delete event confirm");
});

test("recurring events: the Repeat field, the scope choice and a cancelled occurrence have no axe violations (T21)", async ({ page }) => {
  await registerAndConfirm(page, "a11y-repeat");
  await createFamily(page, { familyName: "The Axe Repeaters", colorName: COLOR_NAMES.purple });
  await page.goto("/calendar?view=agenda");

  const form = await openNewEvent(page);
  await form.getByLabel(EVENT_COPY.titleLabel).fill("Practice");
  await form.getByLabel(EVENT_COPY.startDateLabel).fill("2027-01-31");
  await form.getByLabel(EVENT_COPY.startTimeLabel).fill("17:00");
  await form.getByLabel(REPEAT_COPY.fieldLabel, { exact: true }).selectOption("monthly");
  await expect(form.getByLabel(REPEAT_COPY.untilLabel, { exact: true })).toBeVisible();
  await scan(page, "new event form with Repeat set");
  await form.getByLabel(REPEAT_COPY.fieldLabel, { exact: true }).selectOption("weekly");
  await form.getByRole("button", { name: EVENT_COPY.save }).click();
  await expect(form).toBeHidden();

  await page.goto("/calendar?view=agenda&date=2027-01-31");
  await event(page, "Practice").first().click();
  const details = page.getByRole("dialog", { name: EVENT_COPY.detailsTitle });
  await expect(details.getByText(/^Repeats weekly on Sunday/)).toBeVisible();
  await scan(page, "details of a repeating event");
  await details.getByRole("button", { name: EVENT_COPY.edit }).click();
  const edit = page.getByRole("dialog", { name: EVENT_COPY.editTitle });
  await edit.getByRole("button", { name: EVENT_COPY.save }).click();
  const choice = page.getByRole("dialog", { name: REPEAT_COPY.editScopeTitle });
  await expect(choice).toBeVisible();
  await scan(page, "edit scope choice");
  await choice.getByRole("button", { name: EVENT_COPY.cancel }).click();
  await edit.getByRole("button", { name: EVENT_COPY.cancel }).click();

  await details.getByRole("button", { name: EVENT_COPY.delete }).click();
  const remove = page.getByRole("dialog", { name: REPEAT_COPY.deleteScopeTitle });
  await expect(remove).toBeVisible();
  await scan(page, "delete scope choice");
  await remove.getByRole("button", { name: EVENT_COPY.delete }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  const cancelled = page.getByRole("button", { name: /^Cancelled Practice,/ });
  await expect(cancelled).toHaveCount(1);
  await scan(page, "agenda with a cancelled occurrence");
  for (const url of ["/calendar?view=month&month=2027-01", "/calendar?view=week&date=2027-01-31"]) {
    await page.goto(url);
    await expect(page.getByRole("button", { name: /^Cancelled Practice,/ }).first()).toBeVisible();
    await scan(page, `${url} with a cancelled occurrence`);
  }
});

test("home, family and settings have no axe violations", async ({ page }) => {
  const adult = await registerAndConfirm(page, "a11y-screens");
  await createFamily(page, { familyName: "The Screens Family", colorName: COLOR_NAMES.teal });
  await addChild(adult, { name: "Mia", color: "#9333ea" });
  await page.goto("/calendar");
  await createEvent(page, { title: "Piano", visibility: "family", members: ["Mia"] });

  await page.goto("/home");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(event(page, "Piano")).toBeVisible();
  await scan(page, "/home");

  await page.goto("/family");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.getByLabel(INVITE_COPY.emailLabel).fill("guest@example.test");
  await page.getByRole("button", { name: INVITE_COPY.inviteSubmit }).click();
  await expect(page.getByText(INVITE_COPY.sentToast)).toBeVisible();
  await scan(page, "/family with a child and an open invite");

  await page.getByRole("button", { name: FAMILY_COPY.addChild }).click();
  await expect(page.getByLabel(FAMILY_COPY.childNameLabel)).toBeVisible();
  await scan(page, "/family add-child form");
  await page.getByRole("button", { name: FAMILY_COPY.addChildSubmit }).click();
  await expect(page.getByText(FAMILY_COPY.childNameRequired)).toBeVisible();
  await scan(page, "/family add-child form with validation errors");

  await page.getByRole("button", { name: FAMILY_COPY.leaveFamily }).click();
  await expect(page.getByRole("button", { name: FAMILY_COPY.confirmLeave })).toBeVisible();
  await scan(page, "/family leave-family confirm");

  await page.goto("/settings");
  await expect(page.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  await scan(page, "/settings");
});

test("the Reminders section has no axe violations in any state", async ({ page }) => {
  await fakePush(page, { permission: "default" });
  await registerAndConfirm(page, "a11y-reminders");
  await createFamily(page, { familyName: "The Reminder Axe", colorName: COLOR_NAMES.teal });
  await page.goto("/settings");
  const section = page.getByRole("region", { name: REMINDER_COPY.title });
  await expect(section.getByText(REMINDER_COPY.device.off)).toBeVisible();
  await scan(page, "/settings with reminders off");

  await section.getByRole("radio", { name: REMINDER_COPY.modes.each.label }).check();
  await section.getByRole("button", { name: REMINDER_COPY.device.turnOn }).click();
  await expect(section.getByText(REMINDER_COPY.device.on)).toBeVisible();
  await scan(page, "/settings with reminders before each event, on for this device");

  await section.getByRole("radio", { name: REMINDER_COPY.modes.digest.label }).check();
  await page.evaluate(() => localStorage.setItem("e2e-permission", "denied"));
  await scan(page, "/settings with a morning digest");
  await page.reload();
  await expect(section.getByText(REMINDER_COPY.device.blocked)).toBeVisible();
  await scan(page, "/settings with notifications blocked");
});
