import { expect, test, type Locator, type Page } from "@playwright/test";
import { AUTH_COPY, COLOR_NAMES, EVENT_COPY, HOME_COPY, NAV_COPY, SETTINGS_COPY, VISIBILITY_LABELS } from "../src/lib/copy";
import { createEvent, openNewEvent } from "./helpers/events";
import { createFamily } from "./helpers/family";
import { registerAndConfirm } from "./helpers/users";

// The design system in DESIGN.md (D-28, Swiss Transit): Plus Jakarta Sans for titles and body text,
// JetBrains Mono with tabular numerals for times, no masthead rule, one visible 2 px focus ring,
// targets of 24 px or more, no sideways scroll, the privacy hatch, and dark mode from the device.

const DISPLAY_FONT = /plus jakarta sans/i;
const BODY_FONT = /plus jakarta sans/i;
const MONO_FONT = /jetbrains mono/i;

function isDark(): boolean {
  return test.info().project.use.colorScheme === "dark";
}

function isPhone(): boolean {
  return Boolean(test.info().project.use.isMobile);
}

async function expectMonoFigures(locator: Locator, label: string) {
  const style = await locator.evaluate((element) => {
    const computed = getComputedStyle(element);
    return { font: computed.fontFamily, numeric: computed.fontVariantNumeric };
  });
  expect(style.font, `${label} font`).toMatch(MONO_FONT);
  expect(style.numeric, `${label} numerals`).toContain("tabular-nums");
}

/** The relative luminance (0 to 1) of a CSS color, read back through a canvas so any syntax works. */
function luminanceOf(page: Page, color: string): Promise<number> {
  return page.evaluate((value) => {
    const canvas = document.createElement("canvas");
    canvas.width = 1;
    canvas.height = 1;
    const context = canvas.getContext("2d")!;
    context.fillStyle = value;
    context.fillRect(0, 0, 1, 1);
    const [r, g, b] = context.getImageData(0, 0, 1, 1).data;
    const channel = (c: number) => {
      const s = c / 255;
      return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
  }, color);
}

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
    // No masthead rule (D-28): neither the title nor its header draws a bottom border.
    const rules = await heading.evaluate((element) => [
      getComputedStyle(element).borderBottomWidth,
      getComputedStyle(element.closest("header") ?? element.parentElement!).borderBottomWidth,
    ]);
    expect(rules, `${path} title rule`).toEqual(["0px", "0px"]);
    await expectNoSideScroll(page, path);
  }

  await page.goto("/home");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const calendarLink = mainNav(page).getByRole("link", { name: NAV_COPY.calendar });
  await tabTo(page, calendarLink);
  await expectFocusRing(calendarLink);

  if (isPhone()) {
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

test("calendar: period title and dialog titles are sans, today is an accent disc", async ({
  page,
}) => {
  await registerAndConfirm(page, "design-calendar");
  await createFamily(page, { familyName: "The Planners", colorName: COLOR_NAMES.amber });

  await page.goto("/calendar?view=month");
  const period = page.locator("h2[aria-live]");
  await expect(period).toBeVisible();
  expect(await fontOf(period)).toMatch(DISPLAY_FONT);
  expect(await period.evaluate((element) => getComputedStyle(element.parentElement!).borderBottomWidth)).toBe("0px");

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

test("times: rows and hour labels are JetBrains Mono with tabular numerals", async ({ page }) => {
  await registerAndConfirm(page, "design-mono");
  await createFamily(page, { familyName: "The Timetables", colorName: COLOR_NAMES.blue });
  await page.goto("/calendar?view=agenda");
  await createEvent(page, { title: "Standup", visibility: "shared" });

  const row = page.getByRole("button", { name: /^Standup,/ });
  await expect(row).toBeVisible();
  await expectMonoFigures(row.locator(".mono-figures").first(), "agenda row time");
  expect(await fontOf(row.getByText("Standup", { exact: true }))).toMatch(BODY_FONT);

  if (!isPhone()) {
    await page.goto("/calendar?view=week");
    const hour = page.locator(".mono-figures", { hasText: /^7 AM$/ }).first();
    await expect(hour).toBeAttached();
    await expectMonoFigures(hour, "week hour label");
  }
});

test("privacy: the viewer's own private row has the hatch and a lock; a shared row has neither", { tag: ["@ac-16"] }, async ({
  page,
}) => {
  await registerAndConfirm(page, "design-hatch");
  await createFamily(page, { familyName: "The Hatches", colorName: COLOR_NAMES.green });
  await page.goto("/calendar?view=agenda");
  await createEvent(page, { title: "Therapy", visibility: "private" });
  await createEvent(page, { title: "Groceries", visibility: "shared" });

  const privateRow = page.getByRole("button", { name: /^Therapy,/ });
  await expect(privateRow).toHaveAttribute("data-visibility", "private");
  await expect(privateRow).toHaveAccessibleName(new RegExp(`, ${VISIBILITY_LABELS.private}$`));
  expect(await privateRow.evaluate((element) => getComputedStyle(element).backgroundImage)).toContain(
    "repeating-linear-gradient",
  );
  await expect(privateRow.locator("svg.lucide-lock")).toBeVisible();

  const sharedRow = page.getByRole("button", { name: /^Groceries,/ });
  await expect(sharedRow).toBeVisible();
  await expect(sharedRow).not.toHaveAttribute("data-visibility", "private");
  expect(await sharedRow.evaluate((element) => getComputedStyle(element).backgroundImage)).toBe("none");
  await expect(sharedRow.locator("svg.lucide-lock")).toHaveCount(0);
});

test("color scheme: the page follows the device setting", async ({ page }) => {
  await page.goto("/login");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const prefersDark = await page.evaluate(() => matchMedia("(prefers-color-scheme: dark)").matches);
  expect(prefersDark).toBe(isDark());

  const { body, token } = await page.evaluate(() => {
    const probe = document.createElement("div");
    probe.style.backgroundColor = "var(--background)";
    document.body.append(probe);
    const token = getComputedStyle(probe).backgroundColor;
    probe.remove();
    return { body: getComputedStyle(document.body).backgroundColor, token };
  });
  expect(body).toBe(token);
  const luminance = await luminanceOf(page, body);
  if (isDark()) expect(luminance).toBeLessThan(0.1);
  else expect(luminance).toBeGreaterThan(0.9);
});

test("home: the + Event pill alone has the float shadow; the date and the counts are mono", async ({ page }) => {
  await registerAndConfirm(page, "design-home");
  await createFamily(page, { familyName: "The Floats", colorName: COLOR_NAMES.teal });
  await page.goto("/home");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await createEvent(page, { title: "Float check", visibility: "shared" });

  // Every visible button and row but the pill is flat. The pill floats in light mode and is flat in dark.
  const shadows = await page.evaluate(() =>
    [...document.querySelectorAll("button, [data-emphasis]")]
      // Drawn on screen: a display:none control (the pill on desktop) has no boxes.
      .filter((element) => element.getClientRects().length > 0)
      .map((element) => ({
        label: element.getAttribute("aria-label") ?? element.textContent ?? "",
        shadow: getComputedStyle(element).boxShadow,
      })),
  );
  const pill = shadows.filter((entry) => entry.label === EVENT_COPY.newEventButton);
  const others = shadows.filter((entry) => entry.label !== EVENT_COPY.newEventButton);
  expect(others.length).toBeGreaterThan(0);
  expect(others.filter((entry) => entry.shadow !== "none")).toEqual([]);
  if (isPhone()) {
    expect(pill).toHaveLength(1);
    if (!isDark()) expect(pill[0].shadow).not.toBe("none");
  } else {
    expect(pill.filter((entry) => entry.shadow !== "none")).toEqual([]);
  }

  const pulse = page.getByRole("region", { name: HOME_COPY.membersHeading });
  await expectMonoFigures(pulse.getByRole("button", { name: /^Family,/ }).getByText("0", { exact: true }), "Pulse count");
  await expectMonoFigures(page.getByText(/^W\d{2}$/), "week tag");
  expect(await fontOf(page.getByRole("heading", { level: 1 }))).toMatch(DISPLAY_FONT);
});
