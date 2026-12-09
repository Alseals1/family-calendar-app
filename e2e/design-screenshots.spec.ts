import { join } from "node:path";
import { expect, test } from "@playwright/test";
import { AUTH_COPY, COLOR_NAMES, HOME_COPY } from "../src/lib/copy";
import { addChild } from "./helpers/children";
import { createEvent, openNewEvent } from "./helpers/events";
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

  const adult = await registerAndConfirm(page, "shots");
  await shot("onboarding");

  await createFamily(page, { familyName: "The Screenshots", colorName: COLOR_NAMES.teal });
  await addChild(adult, { name: "Mia", color: "#9333ea" });
  await page.goto("/calendar?view=agenda");
  await createEvent(page, { title: "School run", visibility: "family" });
  await createEvent(page, { title: "Swim lesson", visibility: "family", members: ["Mia"] });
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
    if (screen === "home") {
      // Home with a person selected: the check, the 6 px bars and the muted rows (T26).
      await page.getByRole("button", { name: /^Mia,/ }).click();
      await shot("home-selected");
      await page.getByRole("button", { name: HOME_COPY.showAll }).click();
    }
  }
});
