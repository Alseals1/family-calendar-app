import { expect, type Page } from "@playwright/test";
import { FAMILY_COPY } from "../../src/lib/copy";
import { signInToApi, type Credentials } from "./api";

/** Adds a child to the family of the adult with these credentials. Returns the child's member id. */
export async function addChild(
  adult: Credentials,
  { name, color }: { name: string; color: string },
): Promise<string> {
  const { client, familyId } = await signInToApi(adult);
  const child = await client
    .from("family_members")
    .insert({ family_id: familyId, member_type: "child", member_name: name, calendar_color: color })
    .select("id")
    .single();
  if (child.error) throw child.error;
  return child.data.id;
}

/** On /family, adds a child through the form and waits until the child is listed. */
export async function addChildOnFamilyScreen(page: Page, name: string, colorName: string) {
  await page.getByRole("button", { name: FAMILY_COPY.addChild }).click();
  await page.getByLabel(FAMILY_COPY.childNameLabel).fill(name);
  await page.getByRole("radio", { name: colorName }).check({ force: true });
  await page.getByRole("button", { name: FAMILY_COPY.addChildSubmit }).click();
  // .last(): the toast of the previous child may still be on screen when a test adds several.
  await expect(page.getByText(FAMILY_COPY.childAddedToast).last()).toBeVisible();
  await expect(page.getByRole("listitem", { name, exact: true })).toBeVisible();
}
