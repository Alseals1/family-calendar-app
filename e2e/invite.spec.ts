import { expect, test, type Page } from "@playwright/test";
import { FAMILY_COPY, INVITE_COPY } from "../src/lib/copy";
import { inviteFromNewFamily, newPeerContext, registerFromLink } from "./helpers/family";
import { TEST_NAME, uniqueEmail } from "./helpers/users";

// T08 key flow: adult A invites a spouse by link (no email is sent, D-02); B registers with
// the invited email, accepts, and both share one family. Two browser contexts, one per adult.

const SPOUSE_NAME = "Sam Spouse";

function pendingRow(page: Page, email: string) {
  return page.getByRole("listitem", { name: email });
}

test("an adult invites a spouse, who registers, accepts, and both see each other", { tag: ["@ac-3", "@ac-4"] }, async ({
  page,
  context,
  browser,
}, testInfo) => {
  await context.grantPermissions(["clipboard-read", "clipboard-write"]);
  const spouseEmail = uniqueEmail("spouse");
  const link = await inviteFromNewFamily(page, spouseEmail);

  await page.getByRole("button", { name: INVITE_COPY.copyLink }).click();
  await expect(page.getByText(INVITE_COPY.linkCopied)).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe(link);
  await expect(page.getByText(INVITE_COPY.linkNote)).toBeVisible();
  await expect(pendingRow(page, spouseEmail)).toBeVisible();

  const spouseContext = await newPeerContext(browser, testInfo);
  try {
    const spouse = await spouseContext.newPage();
    await registerFromLink(spouse, link, spouseEmail);
    await spouse.getByLabel(FAMILY_COPY.displayNameLabel).fill(SPOUSE_NAME);
    await spouse.getByRole("button", { name: INVITE_COPY.acceptSubmit }).click();
    await expect(spouse.getByText(INVITE_COPY.acceptedToast)).toBeVisible();
    await expect(spouse).toHaveURL(/\/calendar$/);

    await spouse.goto("/family");
    await expect(spouse.getByText("The Invite Family")).toBeVisible();
    await expect(spouse.getByRole("listitem").filter({ hasText: TEST_NAME })).toContainText(FAMILY_COPY.ownerLabel);
    await expect(spouse.getByRole("listitem").filter({ hasText: SPOUSE_NAME })).toBeVisible();
  } finally {
    await spouseContext.close();
  }

  await page.reload();
  await expect(page.getByRole("listitem").filter({ hasText: TEST_NAME })).toBeVisible();
  await expect(page.getByRole("listitem").filter({ hasText: SPOUSE_NAME })).toBeVisible();
  await expect(page.getByText(INVITE_COPY.familyFull)).toBeVisible();
  await expect(page.getByLabel(INVITE_COPY.emailLabel)).toHaveCount(0);
  await expect(page.getByRole("heading", { name: INVITE_COPY.pendingHeading })).toHaveCount(0);
});

test("a revoked invitation disappears and its link no longer works", async ({ page, browser }, testInfo) => {
  const spouseEmail = uniqueEmail("revoked");
  const link = await inviteFromNewFamily(page, spouseEmail);

  const row = pendingRow(page, spouseEmail);
  await row.getByRole("button", { name: INVITE_COPY.revoke }).click();
  await row.getByRole("button", { name: INVITE_COPY.confirmRevoke }).click();
  await expect(page.getByText(INVITE_COPY.revokedToast)).toBeVisible();
  await expect(page.getByLabel(INVITE_COPY.linkLabel)).toHaveCount(0);
  await expect(page.getByRole("button", { name: INVITE_COPY.copyLink })).toHaveCount(0);
  await expect(page.getByText(INVITE_COPY.sentToast)).toHaveCount(0);
  await expect(page.getByLabel(INVITE_COPY.emailLabel)).toHaveValue("");
  await expect(pendingRow(page, spouseEmail)).toHaveCount(0);
  await page.reload();
  await expect(pendingRow(page, spouseEmail)).toHaveCount(0);

  const spouseContext = await newPeerContext(browser, testInfo);
  try {
    const spouse = await spouseContext.newPage();
    await registerFromLink(spouse, link, spouseEmail);
    await spouse.getByRole("button", { name: INVITE_COPY.acceptSubmit }).click();
    await expect(spouse.getByText(INVITE_COPY.errors.invitation_revoked)).toBeVisible();
  } finally {
    await spouseContext.close();
  }
});
