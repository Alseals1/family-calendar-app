import { expect, type Browser, type BrowserContext, type Page, type TestInfo } from "@playwright/test";
import { COLOR_NAMES, FAMILY_COPY, INVITE_COPY } from "../../src/lib/copy";
import type { Credentials } from "./api";
import { confirmPathFor } from "./mailpit";
import { fillRegister, registerAndConfirm, TEST_PASSWORD, uniqueEmail } from "./users";

/** On /onboarding, creates a family and waits for /calendar. Keeps the prefilled name. */
export async function createFamily(
  page: Page,
  { familyName, colorName }: { familyName: string; colorName: string },
) {
  await page.getByLabel(FAMILY_COPY.familyNameLabel).fill(familyName);
  await page.getByRole("radio", { name: colorName }).check({ force: true });
  await page.getByRole("button", { name: FAMILY_COPY.submit }).click();
  await expect(page).toHaveURL(/\/calendar$/);
}

/** A second, separate browser context with the same base URL and viewport as the project. */
export async function newPeerContext(browser: Browser, testInfo: TestInfo): Promise<BrowserContext> {
  const { baseURL, viewport, isMobile, hasTouch, deviceScaleFactor, userAgent, colorScheme, reducedMotion } =
    testInfo.project.use;
  return browser.newContext({
    baseURL,
    viewport,
    isMobile,
    hasTouch,
    deviceScaleFactor,
    userAgent,
    colorScheme,
    reducedMotion,
  });
}

/** A signs up, creates a family, opens /family and creates an invite link for `email`. */
export async function inviteFromNewFamily(page: Page, email: string): Promise<string> {
  await registerAndConfirm(page, "inviter");
  await createFamily(page, { familyName: "The Invite Family", colorName: COLOR_NAMES.green });
  return inviteSpouse(page, email);
}

/** An adult with a family opens /family and creates an invite link for `email`. */
async function inviteSpouse(page: Page, email: string): Promise<string> {
  await page.goto("/family");
  await page.getByLabel(INVITE_COPY.emailLabel).fill(email);
  await page.getByRole("button", { name: INVITE_COPY.inviteSubmit }).click();
  await expect(page.getByText(INVITE_COPY.sentToast)).toBeVisible();
  const link = await page.getByLabel(INVITE_COPY.linkLabel).inputValue();
  expect(link).toMatch(/\/invite\/[0-9a-f]{64}$/);
  return link;
}

/** B opens the link signed out, registers with `email`, confirms it, and is back on the invite. */
export async function registerFromLink(spouse: Page, link: string, email: string) {
  await spouse.goto(link);
  await spouse.getByRole("link", { name: INVITE_COPY.createAccount }).click();
  await fillRegister(spouse, email, { navigate: false });
  await spouse.goto(await confirmPathFor(email));
  await expect(spouse).toHaveURL(new URL(link).pathname);
}

/**
 * `page` signs up and creates a family (as the owner); a spouse in a second browser context
 * registers, accepts the invite and joins as `spouseName`. The caller closes `spouseContext`.
 */
export async function familyWithSpouse(
  page: Page,
  browser: Browser,
  testInfo: TestInfo,
  spouseName: string,
): Promise<{ spouse: Page; spouseContext: BrowserContext; adults: { owner: Credentials; spouse: Credentials } }> {
  const spouseEmail = uniqueEmail("spouse");
  const owner = await registerAndConfirm(page, "inviter");
  await createFamily(page, { familyName: "The Invite Family", colorName: COLOR_NAMES.green });
  const link = await inviteSpouse(page, spouseEmail);
  const spouseContext = await newPeerContext(browser, testInfo);
  const spouse = await spouseContext.newPage();
  await registerFromLink(spouse, link, spouseEmail);
  await spouse.getByLabel(FAMILY_COPY.displayNameLabel).fill(spouseName);
  await spouse.getByRole("button", { name: INVITE_COPY.acceptSubmit }).click();
  await expect(spouse).toHaveURL(/\/calendar$/);
  const adults = { owner, spouse: { email: spouseEmail, password: TEST_PASSWORD } };
  return { spouse, spouseContext, adults };
}
