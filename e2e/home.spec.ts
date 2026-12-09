import { expect, test } from "@playwright/test";
import { dayTag } from "../src/lib/calendar/labels";
import { localDateKey } from "../src/lib/calendar/month-grid";
import { addDays } from "../src/lib/calendar/week";
import { APP_NAME, COLOR_NAMES, EVENT_COPY, HOME_COPY, NAV_COPY } from "../src/lib/copy";
import { addChild } from "./helpers/children";
import { openNewEvent } from "./helpers/events";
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
const TIME_ZONE = "America/Chicago";
const today = () => localDateKey(new Date(), TIME_ZONE);

test.describe("signed in", () => {
  test.use({ timezoneId: TIME_ZONE });

  test("an event created for today appears on Home", async ({ page }) => {
    await registerAndConfirm(page, "home");
    await createFamily(page, { familyName: "The Homes", colorName: COLOR_NAMES.teal });
    await page.goto("/home");

    await expect(page.getByRole("heading", { level: 1, name: "Home" })).toBeVisible();
    await expect(page.getByRole("button", { name: EVENT_COPY.newEventButton, exact: true })).toHaveCount(1);
    const members = page.getByRole("region", { name: HOME_COPY.membersHeading });
    await expect(members.getByText(TEST_NAME)).toBeVisible();
    await expect(page.getByRole("heading", { name: HOME_COPY.emptyTitle })).toBeVisible();

    const title = `Home check ${Date.now()}`;
    // One "New event" button is in the accessibility tree: the pill on a phone, the sidebar's on desktop.
    const dialog = await openNewEvent(page);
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

  // #65: a timed event that spans several days repeats on each day, with a long time range.
  test("a multi-day timed event's rows stay readable on Home", async ({ page }) => {
    await registerAndConfirm(page, "home-multiday");
    await createFamily(page, { familyName: "The Overnights", colorName: COLOR_NAMES.teal });
    await page.goto("/home");

    // +2 to +4 keeps all three days in "Next 7 days" even if the clock passes midnight during the run.
    const start = addDays(today(), 2);
    const end = addDays(today(), 4);
    const title = "Late night cross midnight";

    const dialog = await openNewEvent(page);
    await dialog.getByLabel(EVENT_COPY.titleLabel).fill(title);
    await dialog.getByLabel(EVENT_COPY.startDateLabel).fill(start);
    await dialog.getByLabel(EVENT_COPY.startTimeLabel).fill("23:00");
    await dialog.getByLabel(EVENT_COPY.endDateLabel).fill(end);
    await dialog.getByLabel(EVENT_COPY.endTimeLabel).fill("01:00");
    await dialog.getByRole("button", { name: EVENT_COPY.save }).click();
    await expect(dialog).toBeHidden();

    const upcoming = page.getByRole("region", { name: HOME_COPY.upcomingHeading });
    // The time column says where each day of the event stands: its start, all day in the middle, its end.
    const timeOn = { [start]: "11:00 PM", [addDays(start, 1)]: EVENT_COPY.allDay, [end]: HOME_COPY.until("1:00 AM") };
    for (const day of [start, addDays(start, 1), end]) {
      const section = upcoming.locator("section", { has: page.getByRole("heading", { level: 3, name: dayTag(day) }) });
      const row = section.getByRole("button", { name: new RegExp(`^${title},`) });
      await expect(row).toBeVisible();
      await expect(section.getByText(timeOn[day], { exact: true })).toBeVisible();

      const box = await row.boundingBox();
      const titleBox = await row.getByText(title, { exact: true }).boundingBox();
      // The title stays on one line and the row stays short.
      expect(box!.height).toBeLessThan(120);
      expect(titleBox!.height).toBeLessThan(40);
    }

    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(fits).toBe(true);
  });
  // T26: the Family Pulse bar.
  const allDayEvent = async (page: import("@playwright/test").Page, title: string, members: string[] = []) => {
    const dialog = await openNewEvent(page);
    await dialog.getByLabel(EVENT_COPY.titleLabel).fill(title);
    // All day, so the clock cannot roll the event into tomorrow while the test runs.
    await dialog.getByLabel(EVENT_COPY.allDayLabel).check();
    for (const member of members) await dialog.getByRole("checkbox", { name: member }).check({ force: true });
    await dialog.getByRole("button", { name: EVENT_COPY.save }).click();
    await expect(dialog).toBeHidden();
  };

  test("tapping a person in the Pulse bar highlights their events", async ({ page }) => {
    const adult = await registerAndConfirm(page, "home-pulse");
    await createFamily(page, { familyName: "The Pulses", colorName: COLOR_NAMES.teal });
    await addChild(adult, { name: "Mia", color: "#9333ea" });
    await page.goto("/home");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

    await allDayEvent(page, "Swim lesson", ["Mia"]);
    await allDayEvent(page, "My dentist");

    const pulse = page.getByRole("region", { name: HOME_COPY.membersHeading });
    const mia = pulse.getByRole("button", { name: /^Mia,/ });
    await expect(mia).toContainText("1");
    await expect(pulse.getByRole("button", { name: /^Mia,/ })).toHaveAccessibleName("Mia, 1 event today");
    await expect(pulse.getByText(HOME_COPY.pulseYou)).toHaveCount(1);
    await expect(page.getByRole("button", { name: HOME_COPY.showAll })).toHaveCount(0);

    await mia.click();
    await expect(mia).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByRole("button", { name: /^Swim lesson,/ })).toHaveAttribute("data-emphasis", "selected");
    await expect(page.getByRole("button", { name: /^My dentist,/ })).toHaveAttribute("data-emphasis", "muted");

    await page.getByRole("button", { name: HOME_COPY.showAll }).click();
    await expect(mia).toHaveAttribute("aria-pressed", "false");
    await expect(page.getByRole("button", { name: /^My dentist,/ })).toHaveAttribute("data-emphasis", "none");
    await expect(mia).toBeFocused();
  });

  test("six or more Pulse columns scroll inside the bar, not the page", async ({ page }) => {
    const adult = await registerAndConfirm(page, "home-pulse-wide");
    await createFamily(page, { familyName: "The Wides", colorName: COLOR_NAMES.teal });
    for (const [name, color] of [["Ann", "#16a34a"], ["Ben", "#ea580c"], ["Cy", "#9333ea"], ["Di", "#dc2626"], ["Ed", "#db2777"]]) {
      await addChild(adult, { name, color });
    }
    await page.goto("/home");
    const pulse = page.getByRole("region", { name: HOME_COPY.membersHeading });
    await expect(pulse.getByRole("button")).toHaveCount(7);
    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(fits).toBe(true);
    if (page.viewportSize()!.width < 640) {
      const scrolls = await pulse.locator("ul").evaluate((ul) => ul.scrollWidth > ul.clientWidth);
      expect(scrolls).toBe(true);
    }
  });

  test("phone: the + Event pill sits above the tab bar, and the last row scrolls clear of it", async ({ page }) => {
    test.skip(page.viewportSize()!.width >= 640, "the pill is a phone control");
    await registerAndConfirm(page, "home-pill");
    await createFamily(page, { familyName: "The Pills", colorName: COLOR_NAMES.teal });
    await page.goto("/home");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    for (const title of ["One", "Two", "Three", "Four", "Five", "Six"]) await allDayEvent(page, title);

    // In three days, so the last row is the last one in Next 7 days.
    const dialog = await openNewEvent(page);
    await dialog.getByLabel(EVENT_COPY.titleLabel).fill("Last row");
    await dialog.getByLabel(EVENT_COPY.allDayLabel).check();
    await dialog.getByLabel(EVENT_COPY.startDateLabel).fill(addDays(today(), 3));
    await dialog.getByLabel(EVENT_COPY.endDateLabel).fill(addDays(today(), 3));
    await dialog.getByRole("button", { name: EVENT_COPY.save }).click();
    await expect(dialog).toBeHidden();

    const pill = page.getByRole("button", { name: EVENT_COPY.newEventButton, exact: true });
    const tabBar = page.getByRole("navigation", { name: NAV_COPY.mainLabel });
    const pillBox = (await pill.boundingBox())!;
    const barBox = (await tabBar.boundingBox())!;
    expect(pillBox.y + pillBox.height).toBeLessThanOrEqual(barBox.y);
    expect(pillBox.x + pillBox.width).toBeGreaterThan(page.viewportSize()!.width - 32);

    const last = page.getByRole("button", { name: /^Last row,/ });
    // Scroll to the very end (again on each try: the page may still be laying out or animating a scroll),
    // then the last row's bottom edge must be above the pill.
    await expect
      .poll(async () => {
        await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
        const box = (await last.boundingBox())!;
        return box.y + box.height;
      })
      .toBeLessThanOrEqual(pillBox.y);
  });

  test("desktop: New event is at the top of the sidebar and opens the dialog", async ({ page }) => {
    test.skip(page.viewportSize()!.width < 640, "the sidebar is a desktop control");
    await registerAndConfirm(page, "home-sidebar");
    await createFamily(page, { familyName: "The Sidebars", colorName: COLOR_NAMES.teal });
    await page.goto("/home");
    const sidebar = page.getByRole("navigation", { name: NAV_COPY.mainLabel });
    const button = sidebar.getByRole("button", { name: EVENT_COPY.newEventButton, exact: true });
    await expect(button).toBeEnabled();
    const box = (await button.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    await button.click();
    await expect(page.getByRole("dialog", { name: EVENT_COPY.createTitle })).toBeVisible();

    // The sidebar button is for Home only in T26: Calendar keeps its header button.
    await page.keyboard.press("Escape");
    await page.goto("/calendar");
    await expect(page.getByRole("button", { name: EVENT_COPY.newEventButton, exact: true })).toHaveCount(1);
    await expect(sidebar.getByRole("button", { name: EVENT_COPY.newEventButton, exact: true })).toHaveCount(0);
  });
});
