import { expect, test, type Page } from "@playwright/test";
import { addDays } from "../src/lib/calendar/week";
import { localDateKey } from "../src/lib/calendar/month-grid";
import { toAllDayRange } from "../src/lib/dates/all-day";
import { localDateTimeToUtc } from "../src/lib/dates/zoned";
import { CALENDAR_COPY, COLOR_NAMES, EVENT_COPY, HOME_COPY, NAV_COPY, OVERLAP_COPY } from "../src/lib/copy";
import { expectNoA11yViolations } from "./helpers/axe";
import { addChild, addChildOnFamilyScreen } from "./helpers/children";
import { createEvent, insertEvents, type NewEvent } from "./helpers/events";
import { createFamily, familyWithSpouse } from "./helpers/family";
import { registerAndConfirm } from "./helpers/users";

// T22 / D-25: the overlap warning in Home, the week and the agenda. Runs at 1280x800 and 390x844.
// The warning shows when two events the viewer can see overlap and share a person, and it never
// names an event the viewer cannot see. Made-up data only.

const ZONE = "America/Chicago";
test.use({ timezoneId: ZONE });
test.setTimeout(180_000);

const VIEWS = ["/home", "/calendar?view=week", "/calendar?view=agenda"] as const;

const notice = (page: Page) => page.getByRole("region", { name: OVERLAP_COPY.regionLabel });

test("a shared child's two overlapping events show a warning that can be opened, dismissed and returns on reload", async ({ page }) => {
  await registerAndConfirm(page, "overlap");
  await createFamily(page, { familyName: "The Overlap Family", colorName: COLOR_NAMES.blue });
  await page.goto("/family");
  await addChildOnFamilyScreen(page, "Kai", COLOR_NAMES.green);
  await page.goto("/calendar?view=agenda");
  await createEvent(page, { title: "Swim lesson", visibility: "shared", members: ["Kai"], start: "15:00", end: "16:00" });
  await createEvent(page, { title: "Art class", visibility: "shared", members: ["Kai"], start: "15:30", end: "16:30" });

  for (const view of VIEWS) {
    await page.goto(view);
    await expect(notice(page)).toBeVisible();
    await expect(notice(page).getByRole("button", { name: "Swim lesson", exact: true })).toBeVisible();
    await expect(notice(page).getByRole("button", { name: "Art class", exact: true })).toBeVisible();
    await expect(notice(page)).toContainText("Kai");
  }

  // A title opens the existing details dialog.
  await page.goto("/home");
  await notice(page).getByRole("button", { name: "Art class", exact: true }).click();
  const details = page.getByRole("dialog", { name: EVENT_COPY.detailsTitle });
  await expect(details).toBeVisible();
  await expect(details.getByText("Art class")).toBeVisible();
  await details.getByRole("button", { name: EVENT_COPY.close, exact: true }).first().click();
  await expect(details).toBeHidden();

  // The notice passes axe in the light and the dark palette.
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await expect(notice(page)).toBeVisible();
    await expectNoA11yViolations(page, `Home with the overlap notice, ${colorScheme}`);
  }

  // Dismiss hides it for now; nothing is stored, so a reload brings it back.
  await notice(page).getByRole("button", { name: /^Dismiss/ }).click();
  await expect(notice(page)).toHaveCount(0);
  await page.reload();
  await expect(notice(page)).toBeVisible();
});

/**
 * Four overlaps on the next two days (two children, two pairs a day) under an all-day Family event
 * today. The clashes are on days to come, so which of them have "not ended" does not hang on the
 * hour the suite runs.
 */
async function familyWithFourOverlaps(page: Page) {
  const adult = await registerAndConfirm(page, "overlap-many");
  await createFamily(page, { familyName: "The Overlap Family", colorName: COLOR_NAMES.blue });
  const kai = await addChild(adult, { name: "Kai", color: "#16a34a" });
  const remy = await addChild(adult, { name: "Remy", color: "#ea580c" });

  const today = localDateKey(new Date(), ZONE);
  const { startTime, endTime } = toAllDayRange(today, today);
  const events: NewEvent[] = [{ title: "No school", visibility: "family", start: startTime, end: endTime, allDay: true }];
  for (const day of [1, 2].map((n) => addDays(today, n))) {
    const at = (title: string, child: string, from: string, to: string): NewEvent => ({
      title,
      visibility: "shared",
      start: localDateTimeToUtc(day, from, ZONE),
      end: localDateTimeToUtc(day, to, ZONE),
      memberIds: [child],
    });
    events.push(
      at("Swim lesson", kai, "15:00", "16:00"),
      at("Art class", kai, "15:30", "16:30"),
      at("Piano", remy, "17:00", "18:00"),
      at("Soccer", remy, "17:30", "18:30"),
    );
  }
  await insertEvents(adult, events);
}

test("several overlaps collapse to one row, and today's first event stays on screen", async ({ page }, testInfo) => {
  await familyWithFourOverlaps(page);
  const toggle = notice(page).getByRole("button", { name: /^Show (all|fewer)/ });
  const rows = notice(page).getByRole("listitem");
  const heading = (name: string) => notice(page).getByRole("heading", { level: 2, name });

  for (const view of ["/home", "/calendar?view=agenda"] as const) {
    await page.goto(view);
    await expect(heading("4 overlaps")).toBeVisible();
    await expect(rows).toHaveCount(1);
    await expect(toggle).toHaveAttribute("aria-expanded", "false");

    // Criterion 9, before any scrolling: Home shows the whole first row above the tab bar, the
    // agenda at least its top.
    if (testInfo.project.name === "phone") {
      const first = page.getByRole("button", { name: /^No school,/ }).first();
      await expect(first).toBeVisible();
      const row = (await first.boundingBox())!;
      const tabBar = (await page.getByRole("navigation", { name: NAV_COPY.mainLabel }).boundingBox())!;
      const edge = view === "/home" ? row.y + row.height : row.y;
      expect(edge, `the first event on ${view} is below the fold`).toBeLessThan(tabBar.y);
      expect(await page.evaluate(() => window.scrollY)).toBe(0);
    }
  }

  await page.goto("/home");
  await expect(rows).toHaveCount(1);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await expectNoA11yViolations(page, `Home with a collapsed overlap notice, ${colorScheme}`);
  }

  await toggle.focus();
  await page.keyboard.press("Enter");
  await expect(rows).toHaveCount(4);
  await expect(toggle).toBeFocused();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(toggle).toHaveAccessibleName(OVERLAP_COPY.showFewerLabel);
  for (const colorScheme of ["light", "dark"] as const) {
    await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
    await expectNoA11yViolations(page, `Home with an expanded overlap notice, ${colorScheme}`);
  }
  await page.keyboard.press("Enter");
  await expect(rows).toHaveCount(1);
  await expect(toggle).toBeFocused();

  // Dismissing the row brings the next clash in: the other child's, the same day. Keyboard focus
  // goes to its Dismiss button (#137).
  await rows.getByRole("button", { name: /^Dismiss/ }).focus();
  await page.keyboard.press("Enter");
  await expect(heading("3 overlaps")).toBeVisible();
  await expect(rows).toHaveCount(1);
  await expect(rows.getByRole("button", { name: "Piano", exact: true })).toBeVisible();
  await expect(rows.getByRole("button", { name: /^Dismiss/ })).toBeFocused();

  // The open state does not follow to the calendar; the dismissal does.
  await toggle.click();
  await expect(rows).toHaveCount(3);
  const calendar = page.getByRole("link", { name: NAV_COPY.calendar, exact: true });
  await calendar.click();
  await expect(calendar).toHaveAttribute("aria-current", "page");
  await expect(page.getByRole("heading", { level: 1, name: NAV_COPY.calendar, exact: true })).toBeVisible();
  await expect(heading("3 overlaps")).toBeVisible();
  await expect(rows).toHaveCount(1);
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
});

/** One adult with a child, Kai, on the agenda. */
async function familyWithChild(page: Page, label: string) {
  await registerAndConfirm(page, label);
  await createFamily(page, { familyName: "The Overlap Family", colorName: COLOR_NAMES.blue });
  await page.goto("/family");
  await addChildOnFamilyScreen(page, "Kai", COLOR_NAMES.green);
  await page.goto("/calendar?view=agenda");
}

test("a long unbroken title wraps inside the notice and the page does not scroll sideways", async ({ page }) => {
  const link = `https://example.com/${"a".repeat(120)}`;
  await familyWithChild(page, "overlap-long-title");
  await createEvent(page, { title: link, visibility: "shared", members: ["Kai"], start: "15:00", end: "16:00" });
  await createEvent(page, { title: "Art class", visibility: "shared", members: ["Kai"], start: "15:30", end: "16:30" });

  for (const view of VIEWS) {
    await page.goto(view);
    const title = notice(page).getByRole("button", { name: link, exact: true });
    await expect(title).toBeVisible();
    // The notice keeps to the screen, and nothing inside it is wider than it is.
    const spill = await notice(page).evaluate((section) =>
      Math.max(
        section.scrollWidth - section.clientWidth,
        Math.ceil(section.getBoundingClientRect().right) - document.documentElement.clientWidth,
      ),
    );
    expect(spill, `the notice on ${view} is too wide`).toBeLessThanOrEqual(0);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, `${view} scrolls sideways`).toBeLessThanOrEqual(0);
    await expect(title).toHaveCSS("text-align", "left");
  }
});

test("a dismissed warning stays dismissed after Month view, and returns when the clash changes", async ({ page }) => {
  await familyWithChild(page, "overlap-dismiss");
  await createEvent(page, { title: "Swim lesson", visibility: "shared", members: ["Kai"], start: "15:00", end: "16:00" });
  await createEvent(page, { title: "Art class", visibility: "shared", members: ["Kai"], start: "15:30", end: "16:30" });

  await notice(page).getByRole("button", { name: /^Dismiss/ }).click();
  await expect(notice(page)).toHaveCount(0);

  // Month has no warning, and going there and back is not a reload.
  const views = page.getByRole("navigation", { name: CALENDAR_COPY.viewSwitcherLabel });
  for (const name of [CALENDAR_COPY.views.month, CALENDAR_COPY.views.agenda, CALENDAR_COPY.views.week]) {
    await views.getByRole("link", { name, exact: true }).click();
    await expect(views.getByRole("link", { name, exact: true })).toHaveAttribute("aria-current", "page");
    await expect(notice(page)).toHaveCount(0);
  }
  await views.getByRole("link", { name: CALENDAR_COPY.views.agenda, exact: true }).click();
  await expect(views.getByRole("link", { name: CALENDAR_COPY.views.agenda, exact: true })).toHaveAttribute("aria-current", "page");

  // Moving one event so the two clash at another time is a new warning.
  await page.getByRole("button", { name: /^Art class,/ }).click();
  const details = page.getByRole("dialog", { name: EVENT_COPY.detailsTitle });
  await details.getByRole("button", { name: EVENT_COPY.edit }).click();
  const edit = page.getByRole("dialog", { name: EVENT_COPY.editTitle });
  await edit.getByLabel(EVENT_COPY.startTimeLabel).fill("15:45");
  await edit.getByLabel(EVENT_COPY.endTimeLabel).fill("16:45");
  await edit.getByRole("button", { name: EVENT_COPY.save }).click();
  await expect(edit).toBeHidden();
  await details.getByRole("button", { name: EVENT_COPY.close, exact: true }).first().click();
  await expect(details).toBeHidden();
  await expect(notice(page)).toBeVisible();
  await expect(notice(page).getByRole("button", { name: "Art class", exact: true })).toBeVisible();
});

test("a dismissed warning stays dismissed between Home and Calendar until the page reloads", async ({ page }) => {
  await familyWithChild(page, "overlap-between-pages");
  await createEvent(page, { title: "Swim lesson", visibility: "shared", members: ["Kai"], start: "15:00", end: "16:00" });
  await createEvent(page, { title: "Art class", visibility: "shared", members: ["Kai"], start: "15:30", end: "16:30" });

  // Moves with the app's own navigation, so nothing reloads. The event row shows the page has drawn.
  const open = async (name: typeof NAV_COPY.home | typeof NAV_COPY.calendar) => {
    const link = page.getByRole("link", { name, exact: true });
    await link.click();
    await expect(link).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("heading", { level: 1, name, exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Art class,/ })).toBeVisible();
  };
  const markPage = () => page.evaluate(() => Object.assign(window, { notReloaded: true }));
  const stillMarked = () => page.evaluate(() => "notReloaded" in window);
  const dismiss = () => notice(page).getByRole("button", { name: /^Dismiss/ }).click();

  // Dismissed on Home: gone on the calendar and on the way back.
  await page.goto("/home");
  await markPage();
  await dismiss();
  await expect(notice(page)).toHaveCount(0);
  for (const name of [NAV_COPY.calendar, NAV_COPY.home]) {
    await open(name);
    await expect(notice(page)).toHaveCount(0);
  }
  expect(await stillMarked()).toBe(true);

  // A reload forgets it: nothing was stored.
  await page.reload();
  await expect(notice(page)).toBeVisible();

  // Dismissed on the calendar: the same the other way round.
  await open(NAV_COPY.calendar);
  await markPage();
  await dismiss();
  await expect(notice(page)).toHaveCount(0);
  for (const name of [NAV_COPY.home, NAV_COPY.calendar]) {
    await open(name);
    await expect(notice(page)).toHaveCount(0);
  }
  expect(await stillMarked()).toBe(true);
  await page.reload();
  await expect(notice(page)).toBeVisible();
});

// #137: a weekly clash gives several warnings with the same titles.
test("Dismiss keeps keyboard focus in the warnings, then the schedule heading, and each button names its date", async ({ page }) => {
  await familyWithChild(page, "overlap-focus");
  const weekly = { visibility: "shared" as const, members: ["Kai"], repeat: "weekly" as const };
  await createEvent(page, { ...weekly, title: "Swim lesson", start: "15:00", end: "16:00" });
  await createEvent(page, { ...weekly, title: "Art class", start: "15:30", end: "16:30" });

  const buttons = notice(page).getByRole("button", { name: /^Dismiss/ });
  const periodTitle = page.getByRole("heading", { level: 2 }).filter({ hasText: /\d{4}$/ });
  const screens = [
    { view: "/calendar?view=agenda", count: 5, heading: periodTitle },
    { view: "/calendar?view=week", count: 1, heading: periodTitle },
    { view: "/home", count: 2, heading: page.getByRole("heading", { level: 2, name: HOME_COPY.todayHeading, exact: true }) },
  ];
  // Two or more warnings start collapsed (#136), so the rows beyond the first need the toggle.
  const showAllRows = async (count: number) => {
    if (count > 1) await notice(page).getByRole("button", { name: /^Show all/ }).click();
  };
  const namesOf = () => buttons.evaluateAll((all) => all.map((button) => button.getAttribute("aria-label")));

  for (const { view, count, heading } of screens) {
    await page.goto(view);
    await showAllRows(count);
    await expect(buttons).toHaveCount(count);
    const names = await namesOf();
    expect(new Set(names).size, `Dismiss names on ${view} repeat`).toBe(count);

    // The last row hands focus back to the row before it. A reload then brings it back.
    if (count > 2) {
      await buttons.nth(count - 1).focus();
      await page.keyboard.press("Enter");
      await expect(buttons).toHaveCount(count - 1);
      await expect(buttons.nth(count - 2)).toBeFocused();
      await page.reload();
      await showAllRows(count);
      await expect(buttons).toHaveCount(count);
    }

    await buttons.first().focus();
    for (let left = count - 1; left > 0; left -= 1) {
      await page.keyboard.press("Enter");
      await expect(buttons).toHaveCount(left);
      await expect(buttons.first()).toBeFocused();
    }
    await page.keyboard.press("Enter");
    await expect(notice(page)).toHaveCount(0);
    await expect(heading).toBeFocused();
    await expect(heading).toHaveCSS("outline-style", "solid");
  }

  // Holding Enter down dismisses one warning, not the whole list.
  await page.goto("/calendar?view=agenda");
  await buttons.first().focus();
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter");
  await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  // Collapsed, one row shows, so the count is in the heading.
  await expect(notice(page).getByRole("heading", { level: 2, name: "4 overlaps" })).toBeVisible();
  await expect(buttons).toHaveCount(1);
  await expect(buttons.first()).toBeFocused();
});

test("two events for different children do not show a warning", async ({ page }) => {
  await registerAndConfirm(page, "overlap-two-kids");
  await createFamily(page, { familyName: "The Two Kids Family", colorName: COLOR_NAMES.blue });
  await page.goto("/family");
  await addChildOnFamilyScreen(page, "Kai", COLOR_NAMES.green);
  await addChildOnFamilyScreen(page, "Remy", COLOR_NAMES.orange);
  await page.goto("/calendar?view=agenda");
  await createEvent(page, { title: "Swim lesson", visibility: "shared", members: ["Kai"], start: "15:00", end: "16:00" });
  await createEvent(page, { title: "Art class", visibility: "shared", members: ["Remy"], start: "15:30", end: "16:30" });
  for (const view of VIEWS) {
    await page.goto(view);
    await expect(page.getByRole("button", { name: /^Art class,/ })).toBeVisible();
    await expect(notice(page)).toHaveCount(0);
  }
});

test("B gets no warning, and no trace of A's private event, when B's event overlaps it", async ({ page, browser }, testInfo) => {
  const { spouse, spouseContext } = await familyWithSpouse(page, browser, testInfo, "Sam");
  try {
    await page.goto("/family");
    await addChildOnFamilyScreen(page, "Kai", COLOR_NAMES.green);
    await page.goto("/calendar?view=agenda");
    await createEvent(page, { title: "Secret A", visibility: "private", members: ["Kai"], start: "15:00", end: "16:00" });

    await spouse.goto("/calendar?view=agenda");
    await createEvent(spouse, { title: "B event", visibility: "shared", members: ["Kai"], start: "15:30", end: "16:30" });

    // B: no warning on any view, and A's title is nowhere on the page.
    for (const view of VIEWS) {
      await spouse.goto(view);
      await expect(spouse.getByRole("button", { name: /^B event,/ })).toBeVisible();
      await expect(notice(spouse)).toHaveCount(0);
      await expect(spouse.getByText("Secret A")).toHaveCount(0);
    }

    // A can see both, so A gets the warning.
    await page.goto("/home");
    await expect(notice(page)).toBeVisible();
    await expect(notice(page).getByRole("button", { name: "Secret A", exact: true })).toBeVisible();
    await expect(notice(page).getByRole("button", { name: "B event", exact: true })).toBeVisible();
  } finally {
    await spouseContext.close();
  }
});
