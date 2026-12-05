import { expect, test, type Locator, type Page } from "@playwright/test";
import { AUTH_COPY, COLOR_NAMES, NAV_COPY, SETTINGS_COPY } from "../src/lib/copy";
import { openNewEvent } from "./helpers/events";
import { createFamily } from "./helpers/family";
import { registerAndConfirm } from "./helpers/users";

// The design system in DESIGN.md (#54, D-17): Fraunces for titles, Atkinson Hyperlegible Next for
// body text, one visible 2 px focus ring, targets of 24 px or more, and no sideways scroll.

const DISPLAY_FONT = /fraunces/i;
const BODY_FONT = /atkinson/i;

function mainNav(page: Page) {
  return page.getByRole("navigation", { name: NAV_COPY.mainLabel });
}

function fontOf(locator: Locator): Promise<string> {
  return locator.evaluate((element) => getComputedStyle(element).fontFamily);
}

/** Presses Tab until `target` has focus, so the browser shows it as keyboard focus (:focus-visible). */
async function tabTo(page: Page, target: Locator, maxPresses = 80) {
  for (let i = 0; i < maxPresses; i++) {
    await page.keyboard.press("Tab");
    if (await target.evaluate((element) => element === document.activeElement)) return;
  }
  throw new Error(`Tab never reached ${target}`);
}

async function expectFocusRing(target: Locator) {
  const outline = await target.evaluate((element) => {
    const style = getComputedStyle(element);
    return { style: style.outlineStyle, width: parseFloat(style.outlineWidth) };
  });
  expect(outline.style).toBe("solid");
  expect(outline.width).toBeGreaterThanOrEqual(2);
}

async function expectNoSideScroll(page: Page, label: string) {
  const fits = await page.evaluate(
    () => document.documentElement.scrollWidth <= document.documentElement.clientWidth,
  );
  expect(fits, `${label} has no horizontal scroll`).toBe(true);
}

test("login: display and body fonts, a visible focus ring on the primary button, no sideways scroll", async ({
  page,
}) => {
  await page.goto("/login");
  const heading = page.getByRole("heading", { level: 1, name: AUTH_COPY.loginTitle });
  await expect(heading).toBeVisible();
  expect(await fontOf(heading)).toMatch(DISPLAY_FONT);
  expect(await fontOf(page.locator("body"))).toMatch(BODY_FONT);

  const submit = page.getByRole("button", { name: AUTH_COPY.loginSubmit });
  await tabTo(page, submit);
  await expectFocusRing(submit);

  await expectNoSideScroll(page, "/login");
});

test("signed-in screens: display titles, nav focus and targets, no sideways scroll", { tag: ["@ac-16"] }, async ({ page }) => {
  await registerAndConfirm(page, "design");
  const onboardingHeading = page.getByRole("heading", { level: 1 });
  await expect(onboardingHeading).toBeVisible();
  expect(await fontOf(onboardingHeading)).toMatch(DISPLAY_FONT);
  await expectNoSideScroll(page, "/onboarding");

  await createFamily(page, { familyName: "The Designs", colorName: COLOR_NAMES.teal });

  for (const path of [
    "/calendar?view=month",
    "/calendar?view=week",
    "/calendar?view=agenda",
    "/home",
    "/family",
    "/settings",
  ]) {
    await page.goto(path);
    const heading = page.getByRole("heading", { level: 1 });
    await expect(heading).toBeVisible();
    expect(await fontOf(heading), `${path} title font`).toMatch(DISPLAY_FONT);
    await expectNoSideScroll(page, path);
  }

  await page.goto("/home");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const calendarLink = mainNav(page).getByRole("link", { name: NAV_COPY.calendar });
  await tabTo(page, calendarLink);
  await expectFocusRing(calendarLink);

  if (test.info().project.name === "phone") {
    const links = mainNav(page).getByRole("link");
    await expect(links).toHaveCount(4);
    for (const link of await links.all()) {
      const box = await link.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.width).toBeGreaterThanOrEqual(24);
      expect(box!.height).toBeGreaterThanOrEqual(24);
    }
  }
});

test("forms: the focus ring shows on a native radio and on a color swatch", async ({ page }) => {
  await registerAndConfirm(page, "design-forms");
  await createFamily(page, { familyName: "The Forms", colorName: COLOR_NAMES.teal });

  await page.goto("/settings");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const weekStart = page
    .getByRole("group", { name: SETTINGS_COPY.weekStartsOnLabel })
    .getByRole("radio", { checked: true });
  await tabTo(page, weekStart);
  await expectFocusRing(weekStart);

  await page.goto("/settings");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const swatch = page.getByRole("radio", { name: COLOR_NAMES.teal });
  await tabTo(page, swatch);
  await expectFocusRing(swatch);
});

test("calendar: the period masthead and dialog titles are display type, and today is an ink disc", async ({
  page,
}) => {
  await registerAndConfirm(page, "design-calendar");
  await createFamily(page, { familyName: "The Planners", colorName: COLOR_NAMES.amber });

  await page.goto("/calendar?view=month");
  const period = page.locator("h2[aria-live]");
  await expect(period).toBeVisible();
  expect(await fontOf(period)).toMatch(DISPLAY_FONT);

  const todayDisc = page.locator('button[aria-current="date"] span').first();
  await expect(todayDisc).toBeVisible();
  const { disc, primary } = await todayDisc.evaluate((element) => {
    // Resolve --primary the same way the browser resolves the disc's background.
    const probe = document.createElement("div");
    probe.style.backgroundColor = "var(--primary)";
    document.body.append(probe);
    const primary = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return { disc: getComputedStyle(element).backgroundColor, primary };
  });
  expect(disc).toBe(primary);

  const dialog = await openNewEvent(page);
  expect(await fontOf(dialog.getByRole("heading", { level: 2 }).first())).toMatch(DISPLAY_FONT);
});
