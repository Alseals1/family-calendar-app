import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { localDateKey } from "../src/lib/calendar/month-grid";
import { addDays } from "../src/lib/calendar/week";
import { AUTH_COPY, COLOR_NAMES, DISPLAY_COPY } from "../src/lib/copy";
import { localDateTimeToUtc } from "../src/lib/dates/zoned";
import { addChild } from "./helpers/children";
import { startClockAt } from "./helpers/clock";
import { createDisplayLink } from "./helpers/display";
import { createEvent, insertEvents, openNewEvent, type NewEvent } from "./helpers/events";
import { createFamily } from "./helpers/family";
import { registerAndConfirm } from "./helpers/users";

// Opt-in screenshots for the design review (#54; Swiss Transit, D-28, in light and dark projects). Nothing is compared and nothing is committed:
// the shots differ between macOS and the Linux CI. Run:
//   DESIGN_SCREENSHOTS=1 npx playwright test e2e/design-screenshots.spec.ts
// Playwright empties test-results/ on every run, so set DESIGN_SCREENSHOTS_DIR to keep a set
// (for example the "before" shots) somewhere else.
const OUT_DIR = process.env.DESIGN_SCREENSHOTS_DIR ?? join("test-results", "design-screenshots");

test.skip(!process.env.DESIGN_SCREENSHOTS, "opt-in: set DESIGN_SCREENSHOTS=1");

test("design screenshots of the main screens", async ({ page }) => {
  test.setTimeout(120_000);
  // Shots of the finished state: dialogs fade in, and reduced motion turns the fade off.
  await page.emulateMedia({ reducedMotion: "reduce" });
  const project = test.info().project.name;
  const shot = (screen: string) =>
    page.screenshot({ path: join(OUT_DIR, `${screen}-${project}.png`), fullPage: true });

  await page.goto("/login");
  await expect(page.getByRole("heading", { level: 1, name: AUTH_COPY.loginTitle })).toBeVisible();
  await shot("login");

  await registerAndConfirm(page, "shots");
  await shot("onboarding");

  await createFamily(page, { familyName: "The Screenshots", colorName: COLOR_NAMES.teal });
  await createEvent(page, { title: "School run", visibility: "family" });
  await createEvent(page, { title: "Dentist", visibility: "shared" });
  // The viewer's own private event shows the privacy hatch and lock (D-28).
  await createEvent(page, { title: "Therapy", visibility: "private" });

  for (const view of ["month", "week", "agenda"]) {
    await page.goto(`/calendar?view=${view}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await shot(`calendar-${view}`);
  }

  const dialog = await openNewEvent(page);
  await expect(dialog).toBeVisible();
  await shot("event-dialog");
  await page.keyboard.press("Escape");
  await expect(dialog).toBeHidden();

  for (const screen of ["home", "family", "settings"]) {
    await page.goto(`/${screen}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await shot(screen);
  }
});

// T34: the wall display at 10:30 on a busy day, at the sizes it is meant for.
test.describe("wall display", () => {
  const zone = "America/Chicago";
  test.use({ timezoneId: zone, reducedMotion: "reduce" });

  test("design screenshots of the wall display", async ({ page }) => {
    test.setTimeout(120_000);
    const project = test.info().project.name;
    const adult = await registerAndConfirm(page, "shots-display");
    await createFamily(page, { familyName: "The Screenshots", colorName: COLOR_NAMES.blue });
    const mia = await addChild(adult, { name: "Mia", color: "#16a34a" });
    const leo = await addChild(adult, { name: "Leo", color: "#ea580c" });

    const today = localDateKey(new Date(), zone);
    const at = (title: string, day: number, time: string, memberIds: string[] = []): NewEvent => {
      const start = localDateTimeToUtc(addDays(today, day), time, zone);
      const end = new Date(Date.parse(start) + 3_600_000).toISOString();
      return { title, visibility: "family", start, end, memberIds };
    };
    await insertEvents(adult, [
      at("School run", 0, "08:00", [mia, leo]),
      at("Recycling out", 0, "09:00"),
      at("Dentist", 0, "13:00", [leo]),
      at("Swim lesson", 0, "16:00", [mia]),
      at("Dinner with the grandparents at the lake house", 0, "18:30"),
      at("Piano recital", 1, "17:00", [mia]),
      at("Parent evening", 1, "19:00"),
      at("Football practice", 3, "16:00", [leo]),
      at("Food shop", 5, "10:00"),
    ]);
    const link = await createDisplayLink(page, "Kitchen");

    const sizes = project.startsWith("phone")
      ? [{ width: 390, height: 844 }, { width: 800, height: 1280 }]
      : [{ width: 1280, height: 800 }, { width: 1920, height: 1200 }];
    await startClockAt(page, localDateTimeToUtc(today, "10:30", zone));
    for (const viewport of sizes) {
      await page.setViewportSize(viewport);
      await page.goto(link);
      await expect(page.getByText("Swim lesson")).toBeVisible();
      await page.evaluate(() => document.fonts.ready);
      const shot = (state: string) =>
        page.screenshot({ path: join(OUT_DIR, `display-${state}-${viewport.width}-${project}.png`) });
      await shot("today");
      await page.getByRole("button", { name: /^Mia,/ }).click();
      await expect(page.getByRole("button", { name: DISPLAY_COPY.showAll })).toBeVisible();
      await shot("highlight");
    }
    await page.goto("/display/not-a-token");
    await expect(page.getByText(DISPLAY_COPY.unavailable)).toBeVisible();
    await page.screenshot({ path: join(OUT_DIR, `display-unavailable-${project}.png`) });
  });
});
