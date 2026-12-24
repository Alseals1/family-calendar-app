import { expect, test, type CDPSession, type Page } from "@playwright/test";
import { AUTH_COPY, COLOR_NAMES, REMINDER_COPY } from "../src/lib/copy";
import { signInToApi } from "./helpers/api";
import { createFamily } from "./helpers/family";
import { fakePush, logAlert } from "./helpers/reminders";
import { registerAndConfirm } from "./helpers/users";

// T24 (#79): an empty push arrives and the real service worker shows its notification, signed in and
// signed out. This needs the full Chromium: the default headless shell always denies notifications.
// Install it once with `npx playwright install chromium`. Made-up data only.

test.use({ channel: "chromium", permissions: ["notifications"], timezoneId: "America/Chicago" });

/** Delivers an empty push to this page's service worker, as the browser does. */
async function push(cdp: CDPSession, registrationId: string, origin: string) {
  await cdp.send("ServiceWorker.deliverPushMessage", { origin, registrationId, data: "" });
}

async function watchWorker(page: Page): Promise<{ cdp: CDPSession; registrationId: () => string }> {
  const cdp = await page.context().newCDPSession(page);
  const ids: string[] = [];
  cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => {
    for (const r of registrations) if (!r.isDeleted) ids.push(r.registrationId);
  });
  await cdp.send("ServiceWorker.enable");
  return { cdp, registrationId: () => ids[ids.length - 1] };
}

const shown = (page: Page) =>
  page.evaluate(async () => {
    const registration = await navigator.serviceWorker.getRegistration("/");
    return ((await registration?.getNotifications()) ?? []).map((n) => n.title).sort();
  });

test("a push shows the adult's own text, and the plain line after signing out", async ({ page, baseURL }) => {
  const origin = baseURL as string;
  await fakePush(page);
  const adult = await registerAndConfirm(page, "reminders-push");
  await createFamily(page, { familyName: "The Push Family", colorName: COLOR_NAMES.blue });
  await page.goto("/settings");
  const { cdp, registrationId } = await watchWorker(page);
  const section = page.getByRole("region", { name: REMINDER_COPY.title });
  await section.getByRole("button", { name: REMINDER_COPY.device.turnOn }).click();
  await expect(section.getByText(REMINDER_COPY.device.on)).toBeVisible();
  await expect.poll(registrationId).toBeTruthy();

  // Tomorrow, 18:00 UTC: a day that is not today, so the text names it.
  const start = new Date(Date.now() + 86_400_000);
  start.setUTCHours(18, 0, 0, 0);
  const time = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", weekday: "short", hour: "numeric", minute: "2-digit" });
  const when = time.format(start).replace(",", "").replace(/\u202f/g, " ");
  const { client, userId, familyId } = await signInToApi(adult);
  const add = async (title: string, visibility: "private" | "family") => {
    const { data, error } = await client
      .from("events")
      .insert({
        family_id: familyId,
        created_by: userId,
        title,
        start_time: start.toISOString(),
        end_time: new Date(start.getTime() + 3_600_000).toISOString(),
        visibility,
        calendar_type: visibility === "family" ? "family" : "personal",
      })
      .select("id")
      .single();
    if (error) throw error;
    logAlert(data.id as string);
  };
  await add("Soccer practice", "family");
  await add("Hidden title", "private");

  await push(cdp, registrationId(), origin);
  await expect.poll(() => shown(page)).toEqual([`Private event, ${when}`, `Soccer practice, ${when}`]);

  await page.getByRole("button", { name: AUTH_COPY.logoutLabel }).click();
  await expect(page).toHaveURL(/\/login/);
  await push(cdp, registrationId(), origin);
  await expect.poll(() => shown(page)).toContain(REMINDER_COPY.fallback);
  expect(await shown(page)).toHaveLength(3);
});
