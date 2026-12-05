import { expect, test } from "@playwright/test";
import { addMonths, localDateKey, monthOf } from "../src/lib/calendar/month-grid";
import { dayLabel, monthLabel, weekRangeLabel } from "../src/lib/calendar/labels";
import { weekDays } from "../src/lib/calendar/week";
import { CALENDAR_COPY, COLOR_NAMES, EVENT_COPY } from "../src/lib/copy";
import { createFamily } from "./helpers/family";
import { registerAndConfirm } from "./helpers/users";

// T13: the month view. Runs at 1280x800 and 390x844. The zone is fixed so "today" matches the browser's.
const TIME_ZONE = "America/Chicago";
test.use({ timezoneId: TIME_ZONE });

const today = () => localDateKey(new Date(), TIME_ZONE);

test("navigate months", { tag: ["@ac-13"] }, async ({ page }) => {
  await registerAndConfirm(page, "calendar-nav");
  await createFamily(page, { familyName: "The Lees", colorName: COLOR_NAMES.teal });

  const current = monthOf(today());
  const next = addMonths(current, 1);
  const heading = (month: string) => page.getByRole("heading", { level: 2, name: monthLabel(month) });
  await expect(heading(current)).toBeVisible();

  await page.getByRole("link", { name: CALENDAR_COPY.nextMonth }).click();
  await expect(page).toHaveURL(new RegExp(`/calendar\\?month=${next}$`));
  await expect(heading(next)).toBeVisible();

  await page.getByRole("link", { name: CALENDAR_COPY.previousMonth }).click();
  await expect(heading(current)).toBeVisible();
  await page.getByRole("link", { name: CALENDAR_COPY.previousMonth }).click();
  await expect(heading(addMonths(current, -1))).toBeVisible();

  await page.getByRole("link", { name: CALENDAR_COPY.today }).click();
  await expect(page).toHaveURL(/\/calendar\?view=month$/);
  await expect(heading(current)).toBeVisible();
  await expect(page.getByRole("button", { name: CALENDAR_COPY.newEventOn(dayLabel(today())) })).toHaveAttribute(
    "aria-current",
    "date",
  );
});

test("tapping a date opens the form with that date", async ({ page }) => {
  await registerAndConfirm(page, "calendar-tap");
  await createFamily(page, { familyName: "The Parks", colorName: COLOR_NAMES.purple });

  const next = addMonths(monthOf(today()), 1);
  const date = `${next}-15`;
  await page.goto(`/calendar?month=${next}`);
  await page.getByRole("button", { name: CALENDAR_COPY.newEventOn(dayLabel(date)) }).click();

  const dialog = page.getByRole("dialog", { name: EVENT_COPY.createTitle });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByLabel(EVENT_COPY.startDateLabel)).toHaveValue(date);
  await dialog.getByLabel(EVENT_COPY.titleLabel).fill("Swim meet");
  await dialog.getByRole("button", { name: EVENT_COPY.save }).click();
  await expect(page.getByText(EVENT_COPY.created, { exact: true })).toBeVisible();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: /Swim meet/ })).toBeVisible();
});

test("switch Month → Week → Agenda", { tag: ["@ac-13"] }, async ({ page }) => {
  await registerAndConfirm(page, "calendar-views");
  await createFamily(page, { familyName: "The Okafors", colorName: COLOR_NAMES.green });

  // An all-day event on today keeps the test independent of the clock time.
  await page.getByRole("button", { name: EVENT_COPY.newEventButton, exact: true }).click();
  const dialog = page.getByRole("dialog", { name: EVENT_COPY.createTitle });
  await dialog.getByLabel(EVENT_COPY.titleLabel).fill("Field trip");
  await dialog.getByLabel(EVENT_COPY.allDayLabel).check();
  await dialog.getByRole("button", { name: EVENT_COPY.save }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("button", { name: /^Field trip,/ })).toBeVisible();

  const switcher = page.getByRole("navigation", { name: CALENDAR_COPY.viewSwitcherLabel });
  const link = (name: string) => switcher.getByRole("link", { name });

  await link(CALENDAR_COPY.views.week).click();
  await expect(page).toHaveURL(/view=week/);
  const week = weekDays(today(), 0);
  await expect(page.getByRole("heading", { level: 2, name: weekRangeLabel(week[0], week[6]) })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Field trip,/ })).toBeVisible();
  if (page.viewportSize()!.width < 640) {
    await expect(page.getByRole("heading", { level: 3 })).toHaveCount(7);
  } else {
    await expect(page.getByText("12 AM", { exact: true })).toBeVisible();
  }

  await link(CALENDAR_COPY.views.agenda).click();
  await expect(page).toHaveURL(/view=agenda/);
  const todaySection = page.locator("section", {
    has: page.getByRole("heading", { level: 3, name: dayLabel(today()) }),
  });
  await expect(todaySection.getByRole("button", { name: /^Field trip,/ })).toBeVisible();

  // A reload of /calendar opens the view used last.
  await page.goto("/calendar");
  await expect(link(CALENDAR_COPY.views.agenda)).toHaveAttribute("aria-current", "page");
  await expect(todaySection.getByRole("button", { name: /^Field trip,/ })).toBeVisible();

  await link(CALENDAR_COPY.views.month).click();
  await expect(page.getByRole("heading", { level: 2, name: monthLabel(monthOf(today())) })).toBeVisible();
  await expect(link(CALENDAR_COPY.views.month)).toHaveAttribute("aria-current", "page");
});
