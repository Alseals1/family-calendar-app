import { expect, test } from "@playwright/test";
import { dayLabel } from "../src/lib/calendar/labels";
import { localDateKey } from "../src/lib/calendar/month-grid";
import { addDays } from "../src/lib/calendar/week";
import { APP_NAME, COLOR_NAMES, EVENT_COPY, HOME_COPY, NAV_COPY } from "../src/lib/copy";
import { toAllDayRange } from "../src/lib/dates/all-day";
import { insertEvents } from "./helpers/events";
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

  // #65: a timed event that spans several days repeats on each day, with a long time range.
  test("a multi-day timed event's rows stay readable on Home", async ({ page }) => {
    await registerAndConfirm(page, "home-multiday");
    await createFamily(page, { familyName: "The Overnights", colorName: COLOR_NAMES.teal });
    await page.goto("/home");

    // +2 to +4 keeps all three days in "Next 7 days" even if the clock passes midnight during the run.
    const start = addDays(today(), 2);
    const end = addDays(today(), 4);
    const title = "Late night cross midnight";

    // The empty state has a "New event" button too; the header's comes first in the page.
    await page.getByRole("button", { name: EVENT_COPY.newEventButton, exact: true }).first().click();
    const dialog = page.getByRole("dialog", { name: EVENT_COPY.createTitle });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel(EVENT_COPY.titleLabel).fill(title);
    await dialog.getByLabel(EVENT_COPY.startDateLabel).fill(start);
    await dialog.getByLabel(EVENT_COPY.startTimeLabel).fill("23:00");
    await dialog.getByLabel(EVENT_COPY.endDateLabel).fill(end);
    await dialog.getByLabel(EVENT_COPY.endTimeLabel).fill("01:00");
    await dialog.getByRole("button", { name: EVENT_COPY.save }).click();
    await expect(dialog).toBeHidden();

    const phone = page.viewportSize()!.width < 640;
    const upcoming = page.getByRole("region", { name: HOME_COPY.upcomingHeading });
    for (const day of [start, addDays(start, 1), end]) {
      const row = upcoming
        .locator("section", { has: page.getByRole("heading", { level: 3, name: dayLabel(day) }) })
        .getByRole("button", { name: new RegExp(`^${title},`) });
      await expect(row).toBeVisible();

      const box = await row.boundingBox();
      const titleBox = await row.getByText(title, { exact: true }).boundingBox();
      const timeBox = await row.getByText(/11:00 PM/).boundingBox();
      // The title stays on one line and the row stays short.
      expect(box!.height).toBeLessThan(120);
      expect(titleBox!.height).toBeLessThan(40);
      // On a phone the time sits under the title. On desktop it is under it or fully to its right.
      const under = timeBox!.y >= titleBox!.y + titleBox!.height - 1;
      const right = timeBox!.x >= titleBox!.x + titleBox!.width;
      expect(phone ? under : under || right).toBe(true);
    }

    const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    expect(fits).toBe(true);
  });

  // #132: a title with no spaces, such as a pasted link, must wrap instead of widening the page.
  for (const { name, offset, heading } of [
    { name: "today", offset: 0, heading: HOME_COPY.todayHeading },
    { name: "in the next 7 days", offset: 2, heading: HOME_COPY.upcomingHeading },
  ]) {
    test(`a long unbroken title ${name} wraps in full and Home does not scroll sideways`, async ({ page }) => {
      const adult = await registerAndConfirm(page, "home-long-title");
      await createFamily(page, { familyName: "The Longs", colorName: COLOR_NAMES.teal });
      const title = "a".repeat(140);
      const day = addDays(today(), offset);
      const { startTime: start, endTime: end } = toAllDayRange(day, day);
      await insertEvents(adult, [{ title, visibility: "private", start, end, allDay: true }]);
      await page.goto("/home");

      const text = page.getByRole("region", { name: heading }).getByText(title, { exact: true });
      await expect(text).toBeVisible();
      // #135: on a phone the tab bar stays on the screen.
      const screen = page.viewportSize()!;
      if (screen.width < 640) {
        const nav = page.getByRole("navigation", { name: NAV_COPY.mainLabel });
        for (const link of [NAV_COPY.home, NAV_COPY.calendar, NAV_COPY.family, NAV_COPY.settings]) {
          const box = (await nav.getByRole("link", { name: link, exact: true }).boundingBox())!;
          expect(box.x + box.width, `${link} is off the right of the screen`).toBeLessThanOrEqual(screen.width);
          expect(box.y + box.height, `${link} is off the bottom of the screen`).toBeLessThanOrEqual(screen.height);
        }
      }
      // Not window.innerWidth: in phone emulation it grows with the overflow and hides it.
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, "Home scrolls sideways").toBeLessThanOrEqual(0);
      const whole = await text.evaluate(
        (element) => element.scrollWidth <= element.clientWidth && element.scrollHeight <= element.clientHeight,
      );
      expect(whole, "the title is cut off").toBe(true);
      if (screen.width < 640) {
        expect((await text.boundingBox())!.height, "the title does not wrap").toBeGreaterThan(40);
      }
    });
  }
});
