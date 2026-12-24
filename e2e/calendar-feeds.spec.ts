import { expect, test, type Page } from "@playwright/test";
import { COLOR_NAMES, EVENT_COPY, FEED_COPY } from "../src/lib/copy";
import { FEED_ORIGIN } from "../playwright.config";
import { expectNoA11yViolations } from "./helpers/axe";
import { addChildOnFamilyScreen } from "./helpers/children";
import { createEvent } from "./helpers/events";
import { createFamily, familyWithSpouse } from "./helpers/family";
import { addStaleFeed } from "./helpers/feeds";
import { TEST_NAME, registerAndConfirm } from "./helpers/users";

// T23 (#78): subscribe to a school calendar by link (D-26, D-31, D-32, D-34). A adds a made-up
// feed served on 127.0.0.1 by e2e/helpers/feed-server.mjs; its events show for both adults as
// read-only Family events with the imported marker. B sees the feed but not its link and has no
// controls, and assigns a child. A cannot refresh again within 5 minutes, then removes the feed.
// Runs at 1280x800 and 390x844. Made-up data only.

test.use({ timezoneId: "America/Chicago" });
test.setTimeout(180_000);

const FEED_NAME = "Example Elementary";
const FEED_URL = `${FEED_ORIGIN}/school.ics`;
const IMPORTED = `imported from ${FEED_NAME}`;

const eventButtons = (page: Page, title: string) =>
  page.getByRole("button", { name: new RegExp(`^${title},.*, ${IMPORTED}$`) });
const feedItem = (page: Page) => page.getByRole("listitem").filter({ hasText: FEED_NAME });

test("a subscribed school calendar brings read-only events in for both adults", async ({ page, browser }, testInfo) => {
  const { spouse, spouseContext } = await familyWithSpouse(page, browser, testInfo, "Sam");
  try {
    await page.goto("/family");
    await addChildOnFamilyScreen(page, "Mia", COLOR_NAMES.green);

    // A: the empty state, then the feed is added and refreshed once.
    await page.goto("/settings");
    const section = page.getByRole("region", { name: FEED_COPY.sectionTitle });
    await expect(section.getByText(FEED_COPY.emptyTitle)).toBeVisible();
    await section.getByLabel(FEED_COPY.nameLabel).fill(FEED_NAME);
    await section.getByLabel(FEED_COPY.urlLabel).fill(FEED_URL);
    await section.getByRole("button", { name: FEED_COPY.addSubmit }).click();
    await expect(page.getByText(FEED_COPY.addedToast)).toBeVisible();
    await expect(feedItem(page).getByText(/^Last refreshed/)).toBeVisible();
    await expect(feedItem(page).getByText(FEED_COPY.addedBy(TEST_NAME))).toBeVisible();
    // axe measures a toast mid-fade as low contrast, so check the screen once it has gone.
    await expect(page.getByText(FEED_COPY.addedToast)).toBeHidden({ timeout: 10_000 });

    // A: the same link under another name is refused, and nothing is added (#138).
    await section.getByLabel(FEED_COPY.nameLabel, { exact: true }).fill("School copy");
    await section.getByLabel(FEED_COPY.urlLabel).fill(FEED_URL);
    await section.getByRole("button", { name: FEED_COPY.addSubmit }).click();
    await expect(section.getByRole("alert")).toHaveText(FEED_COPY.alreadyAdded(FEED_NAME));
    await expect(page.getByRole("listitem").filter({ hasText: "School copy" })).toHaveCount(0);
    await expectNoA11yViolations(page, "/settings with a calendar subscription");

    // A: Home and the agenda show the events with the marker.
    await page.goto("/home");
    await expect(eventButtons(page, "Open house")).toBeVisible();
    await expect(eventButtons(page, "Open house").locator("svg.lucide-calendar-arrow-down")).toHaveCount(1);
    await page.goto("/calendar?view=agenda");
    await expect(eventButtons(page, "Robotics practice")).toHaveCount(3);

    // The details are read-only: the source, and no Edit or Delete.
    await eventButtons(page, "Open house").click();
    const details = page.getByRole("dialog", { name: EVENT_COPY.detailsTitle });
    await expect(details.getByText(`Imported from ${FEED_NAME}`)).toBeVisible();
    await expect(details.getByRole("button", { name: EVENT_COPY.edit })).toHaveCount(0);
    await expect(details.getByRole("button", { name: EVENT_COPY.delete, exact: true })).toHaveCount(0);
    await details.getByRole("button", { name: EVENT_COPY.close }).first().click();
    await expect(details).toBeHidden();

    // B: sees the feed's name and who added it, but no link and no controls.
    await spouse.goto("/settings");
    await expect(spouse.getByText(FEED_COPY.duplicateHint)).toBeVisible();
    await expect(feedItem(spouse)).toBeVisible();
    await expect(feedItem(spouse).getByText(FEED_COPY.addedBy(TEST_NAME))).toBeVisible();
    await expect(feedItem(spouse).getByRole("button")).toHaveCount(0);
    expect(await spouse.content()).not.toContain("school.ics");

    // B: assigns Mia to the repeating event, which covers every date of it (D-34).
    await spouse.goto("/calendar?view=agenda");
    await expect(eventButtons(spouse, "Robotics practice")).toHaveCount(3);
    await eventButtons(spouse, "Robotics practice").first().click();
    const spouseDetails = spouse.getByRole("dialog", { name: EVENT_COPY.detailsTitle });
    await spouseDetails.getByRole("group", { name: EVENT_COPY.membersLabel }).getByRole("checkbox", { name: "Mia" }).check();
    await spouseDetails.getByRole("button", { name: FEED_COPY.assignSave }).click();
    await expect(spouse.getByText(FEED_COPY.assignedToast)).toBeVisible();

    // A: every date carries Mia now; a second refresh within 5 minutes is refused and says so.
    await page.goto("/calendar?view=agenda");
    await eventButtons(page, "Robotics practice").last().click();
    await expect(details.getByRole("checkbox", { name: "Mia" })).toBeChecked();
    await details.getByRole("button", { name: EVENT_COPY.close }).first().click();
    await page.goto("/settings");
    await feedItem(page).getByRole("button", { name: FEED_COPY.refreshNow }).click();
    await expect(feedItem(page).getByRole("status")).toHaveText(/You can refresh this calendar again in \d+ minutes?\./);
    await page.goto("/calendar?view=agenda");
    await expect(eventButtons(page, "Robotics practice")).toHaveCount(3);

    // A removes the feed behind the in-app confirm, and its events go for everyone.
    await page.goto("/settings");
    await feedItem(page).getByRole("button", { name: FEED_COPY.removeLabel(FEED_NAME) }).click();
    await page.getByRole("button", { name: FEED_COPY.removeConfirm }).click();
    await expect(page.getByText(FEED_COPY.removedToast)).toBeVisible();
    await spouse.goto("/calendar?view=agenda");
    await expect(eventButtons(spouse, "Robotics practice")).toHaveCount(0);
  } finally {
    await spouseContext.close();
  }
});

test("an event saves while a slow calendar is still refreshing in the background", async ({ page, request }) => {
  const credentials = await registerAndConfirm(page, "slow-feed");
  await createFamily(page, { familyName: "The Slow Feed Family", colorName: COLOR_NAMES.green });
  // Save once first, so the save measured below does not include compiling the action (next dev).
  await createEvent(page, { title: "Warm up" });

  const key = `slow-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const removeFeed = await addStaleFeed(credentials, { name: FEED_NAME, url: `${FEED_ORIGIN}/held/${key}.ics` });
  try {
    // Home asks for the refresh, and the feed does not answer yet.
    let refreshed = false;
    const answer = page.waitForResponse((r) => r.url().endsWith("/api/feeds/refresh-stale")).then((r) => {
      refreshed = true;
      return r;
    });
    const asked = page.waitForRequest((r) => r.url().endsWith("/api/feeds/refresh-stale"), { timeout: 30_000 });
    await page.goto("/home");
    await asked;

    await createEvent(page, { title: "Dentist" });
    expect(refreshed, "the event was saved before the slow calendar answered").toBe(false);

    // Once the feed answers, its events show without a reload.
    await request.get(`${FEED_ORIGIN}/release/${key}`);
    expect(await (await answer).json()).toEqual({ changed: true });
    await expect(eventButtons(page, "Open house")).toBeVisible();
  } finally {
    await removeFeed();
  }
});

test("adding a calendar says when its link can't be read or has no events", async ({ page }) => {
  await registerAndConfirm(page, "feed-messages");
  await createFamily(page, { familyName: "The Unread Feed Family", colorName: COLOR_NAMES.green });
  await page.goto("/settings");
  const section = page.getByRole("region", { name: FEED_COPY.sectionTitle });
  const item = section.getByRole("listitem").filter({ hasText: FEED_NAME });
  const alert = section.getByRole("alert");
  const name = section.getByLabel(FEED_COPY.nameLabel, { exact: true });
  const link = section.getByLabel(FEED_COPY.urlLabel);

  async function add(path: string) {
    await name.fill(FEED_NAME);
    await link.fill(`${FEED_ORIGIN}${path}`);
    await section.getByRole("button", { name: FEED_COPY.addSubmit }).click();
  }
  // Every feed is removed again: the pgTAP files count all feeds in the shared local database.
  async function remove() {
    await item.getByRole("button", { name: FEED_COPY.removeLabel(FEED_NAME) }).click();
    await page.getByRole("button", { name: FEED_COPY.removeConfirm }).click();
    await expect(item).toHaveCount(0);
  }

  // A web page instead of a calendar: saved, and the form says it could not be read.
  await add("/page.html");
  await expect(alert).toHaveText(FEED_COPY.addedUnread(FEED_COPY.errors.not_a_calendar));
  await expect(item.getByText(FEED_COPY.errors.not_a_calendar)).toBeVisible();
  await expect(page.getByText(FEED_COPY.addedToast)).toHaveCount(0);
  await expect(name).toHaveValue("");
  await expect(link).toHaveValue("");
  await expectNoA11yViolations(page, "/settings with a calendar that could not be read");
  await remove();
  await expect(alert).toHaveCount(0);

  // A calendar with nothing in it: read, and it says no events came in.
  await add("/empty.ics");
  await expect(page.getByText(FEED_COPY.addedNoEventsToast)).toBeVisible();
  await expect(item.getByText(/^Last refreshed/)).toBeVisible();
  await expect(page.getByText(FEED_COPY.addedToast, { exact: true })).toHaveCount(0);
  await remove();
});
