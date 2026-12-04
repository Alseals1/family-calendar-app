import { randomBytes } from "node:crypto";
import { expect, test } from "@playwright/test";
import { AUTH_COPY, INVITE_COPY } from "../src/lib/copy";
import { confirmPathFor } from "./helpers/mailpit";
import { fillRegister, registerAndConfirm, uniqueEmail } from "./helpers/users";

// The /invite/<token> page and the way back to it through log in and register (T08).
// Tokens here are random and match no invitation; the full invite flow is in invite.spec.ts.

function madeUpInvitePath() {
  return `/invite/${randomBytes(32).toString("hex")}`;
}

test("a signed-out visitor sees the invitation with links to register or log in", async ({ page }) => {
  const path = madeUpInvitePath();
  await page.goto(path);
  await expect(page).toHaveURL(path);
  await expect(page.getByRole("heading", { level: 1, name: INVITE_COPY.landingHeading })).toBeVisible();
  const next = `next=${encodeURIComponent(path)}`;
  await expect(page.getByRole("link", { name: INVITE_COPY.createAccount })).toHaveAttribute(
    "href",
    `/register?${next}`,
  );
  await expect(page.getByRole("link", { name: INVITE_COPY.logIn })).toHaveAttribute("href", `/login?${next}`);
});

test("a malformed invitation link says it is not valid", async ({ page }) => {
  await page.goto("/invite/not-a-token");
  await expect(page.getByText(INVITE_COPY.invalidLink)).toBeVisible();
  await expect(page.getByRole("link", { name: INVITE_COPY.createAccount })).toHaveCount(0);
});

test("logging in from the invite page comes back to it", async ({ page }) => {
  const { email, password } = await registerAndConfirm(page, "invite-login");
  await page.getByRole("button", { name: AUTH_COPY.logoutLabel }).click();
  await expect(page).toHaveURL(/\/login$/);

  const path = madeUpInvitePath();
  await page.goto(path);
  await page.getByRole("link", { name: INVITE_COPY.logIn }).click();
  await expect(page).toHaveURL(/\/login\?next=/);
  await page.getByLabel(AUTH_COPY.emailLabel).fill(email);
  await page.getByLabel(AUTH_COPY.passwordLabel).fill(password);
  await page.getByRole("button", { name: AUTH_COPY.loginSubmit }).click();
  await expect(page).toHaveURL(path);

  // The token matches no invitation, so accepting is refused with the copy for it.
  await page.getByRole("button", { name: INVITE_COPY.acceptSubmit }).click();
  await expect(page.getByRole("alert")).toHaveText(INVITE_COPY.errors.invitation_not_found);
  await expect(page).toHaveURL(path);
});

test("registering from the invite page and confirming comes back to it", async ({ page }) => {
  const path = madeUpInvitePath();
  await page.goto(path);
  await page.getByRole("link", { name: INVITE_COPY.createAccount }).click();
  await expect(page).toHaveURL(/\/register\?next=/);

  const email = uniqueEmail("invite-register");
  await fillRegister(page, email, { navigate: false });
  await page.goto(await confirmPathFor(email));
  await expect(page).toHaveURL(path);
  await expect(page.getByRole("button", { name: INVITE_COPY.acceptSubmit })).toBeVisible();
  await expect(page.getByText(email)).toBeVisible();
});

test("a login page given a foreign next ignores it", async ({ page }) => {
  const { email, password } = await registerAndConfirm(page, "invite-foreign-next");
  await page.getByRole("button", { name: AUTH_COPY.logoutLabel }).click();
  await page.goto("/login?next=%2F%2Fevil.test");
  await expect(page.locator('input[name="next"]')).toHaveCount(0);
  await page.getByLabel(AUTH_COPY.emailLabel).fill(email);
  await page.getByLabel(AUTH_COPY.passwordLabel).fill(password);
  await page.getByRole("button", { name: AUTH_COPY.loginSubmit }).click();
  await expect(page).toHaveURL(/\/onboarding$/);
});
