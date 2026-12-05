import { expect, test, type Page } from "@playwright/test";
import { AUTH_COPY, COLOR_NAMES, NAV_COPY } from "../src/lib/copy";
import { createFamily } from "./helpers/family";
import { registerAndConfirm } from "./helpers/users";

const SCREENS = [
  { label: NAV_COPY.home, path: "/home" },
  { label: NAV_COPY.calendar, path: "/calendar" },
  { label: NAV_COPY.family, path: "/family" },
  { label: NAV_COPY.settings, path: "/settings" },
] as const;

function mainNav(page: Page) {
  return page.getByRole("navigation", { name: NAV_COPY.mainLabel });
}

async function signedInWithFamily(page: Page, tag: string) {
  await registerAndConfirm(page, tag);
  await createFamily(page, { familyName: "The Navs", colorName: COLOR_NAMES.blue });
}

test("the nav opens each screen and marks it active", async ({ page }) => {
  await signedInWithFamily(page, "nav-open");
  const nav = mainNav(page);
  for (const label of [NAV_COPY.home, NAV_COPY.family, NAV_COPY.settings, NAV_COPY.calendar]) {
    const screen = SCREENS.find((s) => s.label === label)!;
    await nav.getByRole("link", { name: label }).click();
    await expect(page).toHaveURL(new RegExp(`${screen.path}$`));
    await expect(page.getByRole("heading", { level: 1, name: label })).toBeVisible();
    await expect(nav.getByRole("link", { name: label })).toHaveAttribute("aria-current", "page");
    await expect(nav.locator("[aria-current]")).toHaveCount(1);
  }
});

test("the nav is a sidebar on desktop and a bottom bar on phone", { tag: ["@ac-16"] }, async ({ page }) => {
  await signedInWithFamily(page, "nav-place");
  const box = await mainNav(page).boundingBox();
  expect(box).not.toBeNull();
  if (test.info().project.name === "phone") {
    expect(box!.width).toBe(390);
    expect(Math.abs(box!.y + box!.height - 844)).toBeLessThanOrEqual(1);
  } else {
    expect(box!.x).toBe(0);
    expect(box!.height).toBeGreaterThanOrEqual(700);
  }
});

test("nothing covers the Home tab of the phone bottom bar", async ({ page }) => {
  test.skip(test.info().project.name !== "phone", "the bottom bar is phone only");
  await signedInWithFamily(page, "nav-cover");
  const nav = mainNav(page);
  // A client-side nav proves the app is hydrated, so any dev overlay is mounted.
  await nav.getByRole("link", { name: NAV_COPY.settings }).click();
  await expect(page).toHaveURL(/\/settings$/);
  const home = nav.getByRole("link", { name: NAV_COPY.home });
  await expect(home).toBeVisible();
  const onTop = await home.evaluate((link) => {
    const r = link.getBoundingClientRect();
    const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
    return hit !== null && link.contains(hit);
  });
  expect(onTop, "the element at the Home tab's center is the tab itself").toBe(true);
});

test("shell pages have no horizontal scroll", async ({ page }) => {
  await signedInWithFamily(page, "nav-scroll");
  for (const { path } of SCREENS) {
    await page.goto(path);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    const fits = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    );
    expect(fits, `${path} fits the viewport`).toBe(true);
  }
});

test("log out from Settings", async ({ page }) => {
  await signedInWithFamily(page, "nav-logout");
  await mainNav(page).getByRole("link", { name: NAV_COPY.settings }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await page.getByRole("button", { name: AUTH_COPY.logoutLabel }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/home");
  await expect(page).toHaveURL(/\/login$/);
});
