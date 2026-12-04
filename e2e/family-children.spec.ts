import { expect, test, type Page } from "@playwright/test";
import { COLOR_NAMES, FAMILY_COPY } from "../src/lib/copy";
import { createFamily } from "./helpers/family";
import { registerAndConfirm } from "./helpers/users";

// T09: child profiles on the Family screen. Add "Mia" (Green) and "Leo" (Orange), edit Mia's
// color, delete Leo, and upload a photo for Mia. Any adult can do all of it. Made-up data only.

// A real 1x1 PNG, built in memory: no file on disk.
const PNG_1X1 = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);
const ONE_MIB = 1024 * 1024;

async function newFamilyOnFamilyScreen(page: Page) {
  await registerAndConfirm(page, "children");
  await createFamily(page, { familyName: "The Children Family", colorName: COLOR_NAMES.blue });
  await page.goto("/family");
  await expect(page.getByRole("heading", { name: FAMILY_COPY.childrenHeading })).toBeVisible();
}

function childRow(page: Page, name: string) {
  return page.getByRole("listitem", { name, exact: true });
}

async function addChild(page: Page, name: string, colorName: string) {
  await page.getByRole("button", { name: FAMILY_COPY.addChild }).click();
  await page.getByLabel(FAMILY_COPY.childNameLabel).fill(name);
  await page.getByRole("radio", { name: colorName }).check({ force: true });
  await page.getByRole("button", { name: FAMILY_COPY.addChildSubmit }).click();
  await expect(page.getByText(FAMILY_COPY.childAddedToast)).toBeVisible();
  await expect(childRow(page, name)).toBeVisible();
}

test("an adult adds Mia and Leo, edits Mia's color, and deletes Leo", async ({ page }) => {
  await newFamilyOnFamilyScreen(page);
  await expect(page.getByText(FAMILY_COPY.childrenEmpty)).toBeVisible();

  await addChild(page, "Mia", COLOR_NAMES.green);
  await addChild(page, "Leo", COLOR_NAMES.orange);
  await expect(childRow(page, "Mia").locator("[data-avatar]")).toHaveCSS("background-color", "rgb(22, 163, 74)");
  await expect(childRow(page, "Leo").locator("[data-avatar]")).toHaveCSS("background-color", "rgb(234, 88, 12)");

  const mia = childRow(page, "Mia");
  await mia.getByRole("button", { name: FAMILY_COPY.editChild }).click();
  await mia.getByRole("radio", { name: COLOR_NAMES.purple }).check({ force: true });
  await mia.getByRole("button", { name: FAMILY_COPY.saveChild }).click();
  await expect(page.getByText(FAMILY_COPY.childSavedToast)).toBeVisible();
  await expect(childRow(page, "Mia").locator("[data-avatar]")).toHaveCSS("background-color", "rgb(147, 51, 234)");

  const leo = childRow(page, "Leo");
  await leo.getByRole("button", { name: FAMILY_COPY.deleteChild }).click();
  await leo.getByRole("button", { name: FAMILY_COPY.confirmDelete }).click();
  await expect(page.getByText(FAMILY_COPY.childDeletedToast)).toBeVisible();
  await expect(childRow(page, "Leo")).toHaveCount(0);

  // Still true after a reload: it was saved, not just hidden.
  await page.reload();
  await expect(childRow(page, "Mia")).toBeVisible();
  await expect(childRow(page, "Leo")).toHaveCount(0);
  await expect(childRow(page, "Mia").locator("[data-avatar]")).toHaveCSS("background-color", "rgb(147, 51, 234)");

  const fits = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
  expect(fits).toBe(true);
});

test("an adult uploads a photo for Mia and sees it", async ({ page }) => {
  await newFamilyOnFamilyScreen(page);
  await addChild(page, "Mia", COLOR_NAMES.green);

  const mia = childRow(page, "Mia");
  await expect(mia.locator("img")).toHaveCount(0);
  await mia.getByRole("button", { name: FAMILY_COPY.editChild }).click();
  await mia.getByLabel(FAMILY_COPY.photoLabel).setInputFiles({
    name: "mia.png",
    mimeType: "image/png",
    buffer: PNG_1X1,
  });
  await mia.getByRole("button", { name: FAMILY_COPY.saveChild }).click();
  await expect(page.getByText(FAMILY_COPY.childSavedToast)).toBeVisible();

  const img = childRow(page, "Mia").locator("img");
  await expect(img).toBeVisible();
  // The photo is served from the private bucket through a signed URL, and it loads.
  await expect(img).toHaveAttribute("src", /\/storage\/v1\/object\/sign\/avatars\//);
  await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth)).toBe(1);

  await page.reload();
  await expect(childRow(page, "Mia").locator("img")).toBeVisible();
});

test("a photo over 1 MB or of the wrong type is refused in the form", async ({ page }) => {
  await newFamilyOnFamilyScreen(page);
  await page.getByRole("button", { name: FAMILY_COPY.addChild }).click();
  await page.getByLabel(FAMILY_COPY.childNameLabel).fill("Mia");

  await page.getByLabel(FAMILY_COPY.photoLabel).setInputFiles({
    name: "big.png",
    mimeType: "image/png",
    buffer: Buffer.alloc(ONE_MIB + 1),
  });
  await page.getByRole("button", { name: FAMILY_COPY.addChildSubmit }).click();
  await expect(page.getByText(FAMILY_COPY.photoTooBig)).toBeVisible();

  await page.getByLabel(FAMILY_COPY.photoLabel).setInputFiles({
    name: "anim.gif",
    mimeType: "image/gif",
    buffer: PNG_1X1,
  });
  await page.getByRole("button", { name: FAMILY_COPY.addChildSubmit }).click();
  await expect(page.getByText(FAMILY_COPY.photoWrongType)).toBeVisible();

  await expect(childRow(page, "Mia")).toHaveCount(0);
});
