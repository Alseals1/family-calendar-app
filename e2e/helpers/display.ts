import { expect, type Page } from "@playwright/test";
import { DISPLAY_COPY } from "../../src/lib/copy";

/** Creates a wall display link in Settings, closes the dialog and returns the full link. */
export async function createDisplayLink(page: Page, label: string): Promise<string> {
  if (!page.url().endsWith("/settings")) await page.goto("/settings");
  await page.getByLabel(DISPLAY_COPY.labelLabel).fill(label);
  await page.getByRole("button", { name: DISPLAY_COPY.create }).click();
  const dialog = page.getByRole("dialog", { name: DISPLAY_COPY.createdTitle });
  const link = await dialog.getByLabel(DISPLAY_COPY.linkLabel).inputValue();
  await dialog.getByRole("button", { name: DISPLAY_COPY.done }).click();
  await expect(dialog).toBeHidden();
  await expect(page.getByRole("listitem", { name: label, exact: true })).toBeVisible();
  return link;
}

/** Revokes a link in Settings through the in-app dialog. */
export async function revokeDisplayLink(page: Page, label: string) {
  if (!page.url().endsWith("/settings")) await page.goto("/settings");
  await page.getByRole("button", { name: DISPLAY_COPY.revokeNamed(label) }).click();
  const dialog = page.getByRole("dialog", { name: DISPLAY_COPY.revokeTitle(label) });
  await dialog.getByRole("button", { name: DISPLAY_COPY.revoke }).click();
  await expect(page.getByRole("listitem", { name: label, exact: true })).toHaveCount(0);
}
