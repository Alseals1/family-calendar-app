import { expect, test } from "@playwright/test";
import { addMonths, localDateKey, monthOf } from "../src/lib/calendar/month-grid";
import { dayLabel, monthLabel } from "../src/lib/calendar/labels";
import { CALENDAR_COPY, COLOR_NAMES, EVENT_COPY } from "../src/lib/copy";
import { createFamily } from "./helpers/family";
import { registerAndConfirm } from "./helpers/users";

// T13: the month view. Runs at 1280x800 and 390x844. The zone is fixed so "today" matches the browser's.
const TIME_ZONE = "America/Chicago";
test.use({ timezoneId: TIME_ZONE });

const today = () => localDateKey(new Date(), TIME_ZONE);

test("navigate months", async ({ page }) => {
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
  await expect(page).toHaveURL(/\/calendar$/);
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
