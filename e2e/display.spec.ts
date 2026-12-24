import { randomBytes } from "node:crypto";
import { expect, test, type Browser, type Locator, type Page, type TestInfo } from "@playwright/test";
import { addDays } from "../src/lib/calendar/week";
import { dayLabel } from "../src/lib/calendar/labels";
import { localDateKey } from "../src/lib/calendar/month-grid";
import { COLOR_NAMES, DISPLAY_COPY, EVENT_COPY, HOME_COPY } from "../src/lib/copy";
import { toAllDayRange } from "../src/lib/dates/all-day";
import { localDateTimeToUtc } from "../src/lib/dates/zoned";
import { addChild } from "./helpers/children";
import { startClockAt } from "./helpers/clock";
import { createDisplayLink, revokeDisplayLink } from "./helpers/display";
import { deleteAllEvents, insertEvents, type EventVisibility, type NewEvent } from "./helpers/events";
import { createFamily, familyWithSpouse } from "./helpers/family";
import { registerAndConfirm } from "./helpers/users";

// T34 (#120): the wall display. A tablet with no login opens a display link and sees Family events
// only, never a Private or Shared one of either adult. Runs at 1280x800 and 390x844, plus
// 1920x1200 for the tablet on the wall. Made-up data only.

const ZONE = "America/Chicago";
test.use({ timezoneId: ZONE });

const today = () => localDateKey(new Date(), ZONE);

/** An hour-long event at a local time, `day` days from today. */
function at(title: string, visibility: EventVisibility, day: number, time: string, memberIds?: string[]): NewEvent {
  const start = localDateTimeToUtc(addDays(today(), day), time, ZONE);
  return { title, visibility, start, end: new Date(Date.parse(start) + 3_600_000).toISOString(), memberIds };
}

/** An all-day Family event today. */
function allDayToday(title: string): NewEvent {
  const { startTime: start, endTime: end } = toAllDayRange(today(), today());
  return { title, visibility: "family", start, end, allDay: true };
}

/** The tablet: a browser with no session. */
async function openTablet(browser: Browser, testInfo: TestInfo, viewport = testInfo.project.use.viewport) {
  const { baseURL, isMobile, hasTouch, deviceScaleFactor, colorScheme } = testInfo.project.use;
  const context = await browser.newContext({
    baseURL,
    viewport,
    isMobile,
    hasTouch,
    deviceScaleFactor,
    colorScheme,
    timezoneId: ZONE,
  });
  return { context, tablet: await context.newPage() };
}

const region = (page: Page, name: string) => page.getByRole("region", { name });

async function expectNoSidewaysScroll(page: Page) {
  const [scroll, client] = await page.evaluate(() => [
    document.documentElement.scrollWidth,
    document.documentElement.clientWidth,
  ]);
  expect(scroll).toBeLessThanOrEqual(client);
}

test("a display link shows Family events only, and stops when it is revoked", async ({ page, browser }, testInfo) => {
  test.setTimeout(120_000);
  const { spouseContext, adults } = await familyWithSpouse(page, browser, testInfo, "Sam");
  await spouseContext.close();
  const mia = await addChild(adults.owner, { name: "Mia", color: "#16a34a" });
  const hidden = ["A private", "A shared", "B private", "B shared"];
  await insertEvents(adults.owner, [
    at("Pizza night", "family", 0, "12:00", [mia]),
    at("Bins out", "family", 1, "12:00"),
    // On the child too, so the Pulse bar would count it if it leaked.
    at("A private", "private", 0, "12:00", [mia]),
    at("A shared", "shared", 0, "12:00", [mia]),
  ]);
  await insertEvents(adults.spouse, [
    at("Swim lesson", "family", 2, "12:00"),
    at("B private", "private", 0, "12:00", [mia]),
    at("B shared", "shared", 1, "12:00"),
  ]);
  const link = await createDisplayLink(page, "Kitchen");

  const { context, tablet } = await openTablet(browser, testInfo);
  const snapshot = tablet.waitForResponse((response) => response.url().includes("/snapshot?"));
  const document = await tablet.goto(link);

  await test.step("the tablet sees both adults' Family events", async () => {
    await expect(region(tablet, HOME_COPY.todayHeading).getByText("Pizza night")).toBeVisible();
    const upcoming = region(tablet, HOME_COPY.upcomingHeading);
    await expect(upcoming.getByRole("heading", { name: dayLabel(addDays(today(), 1)) })).toBeVisible();
    await expect(upcoming.getByText("Bins out")).toBeAttached();
    await expect(upcoming.getByText("Swim lesson")).toBeAttached();
    await expect(tablet.getByText(DISPLAY_COPY.familyOnly)).toBeVisible();
    await expect(tablet.getByText(/^Updated \d/)).toBeVisible();
    await expect(tablet.getByRole("separator", { name: /^Now, / })).toBeVisible();
  });

  await test.step("no Private or Shared event of either adult, on screen or in the data", async () => {
    for (const title of hidden) await expect(tablet.getByText(title)).toHaveCount(0);
    await expect(tablet.getByRole("button", { name: HOME_COPY.pulseColumn("Mia", 1) })).toBeVisible();
    const body = await (await snapshot).text();
    expect(body).toContain("Pizza night");
    for (const title of hidden) expect(body).not.toContain(title);
    expect(body).not.toContain("@example.test");
    expect(body).not.toContain("The Invite Family");
  });

  await test.step("the page and its data are not indexed, referred or cached", async () => {
    for (const response of [document, await snapshot]) {
      const headers = response?.headers() ?? {};
      expect(headers["x-robots-tag"]).toBe("noindex");
      expect(headers["referrer-policy"]).toBe("no-referrer");
      expect(headers["cache-control"]).toContain("no-store");
    }
  });

  await test.step("there is nothing to edit or open", async () => {
    await expect(tablet.getByRole("navigation")).toHaveCount(0);
    await expect(tablet.getByRole("link")).toHaveCount(0);
    await expect(tablet.getByRole("button", { name: /Pizza night/ })).toHaveCount(0);
  });

  await test.step("tapping a person highlights their events", async () => {
    const column = tablet.getByRole("button", { name: HOME_COPY.pulseColumn("Mia", 1) });
    await column.click();
    await expect(column).toHaveAttribute("aria-pressed", "true");
    await tablet.getByRole("button", { name: DISPLAY_COPY.showAll }).click();
    await expect(column).toHaveAttribute("aria-pressed", "false");
  });

  await test.step("a signed-in adult sees the same Family-only page", async () => {
    await page.goto(link);
    await expect(page.getByText("Pizza night")).toBeVisible();
    for (const title of hidden) await expect(page.getByText(title)).toHaveCount(0);
  });

  await test.step("a revoked link stops working", async () => {
    await page.goto("/settings");
    await revokeDisplayLink(page, "Kitchen");
    await tablet.reload();
    await expect(tablet.getByText(DISPLAY_COPY.unavailable)).toBeVisible();
    await expect(tablet.getByText("Pizza night")).toHaveCount(0);
  });
  await context.close();
});

test("a malformed and an unknown link show the same page, with no family data", async ({ page }) => {
  for (const token of ["not-a-token", randomBytes(32).toString("base64url")]) {
    await page.goto(`/display/${token}`);
    await expect(page).toHaveURL(new RegExp(`/display/${token}$`));
    await expect(page.getByText(DISPLAY_COPY.unavailable)).toBeVisible();
    expect((await page.locator("main").innerText()).trim()).toBe(DISPLAY_COPY.unavailable);
  }
});

test("one all-day event stays in view on a short day, and no row is cut at the top", async ({ page, browser }, testInfo) => {
  test.skip(testInfo.project.name === "phone", "On a phone the page scrolls");
  test.setTimeout(90_000);
  const adult = await registerAndConfirm(page, "display-all-day");
  await createFamily(page, { familyName: "The Short Day Family", colorName: COLOR_NAMES.blue });
  const times = ["08:00", "09:00", "13:00", "16:00"];
  await insertEvents(adult, [allDayToday("No school"), ...times.map((time, i) => at(`Timed ${i + 1}`, "family", 0, time))]);
  const link = await createDisplayLink(page, "Kitchen");
  for (const viewport of [{ width: 1280, height: 800 }, { width: 1920, height: 1200 }]) {
    await test.step(`${viewport.width}x${viewport.height}`, async () => {
      const { context, tablet } = await openTablet(browser, testInfo, viewport);
      await startClockAt(tablet, localDateTimeToUtc(today(), "10:30", ZONE));
      await tablet.goto(link);
      const row = (title: string) => tablet.locator("[data-event-row]").filter({ hasText: title });
      await expect(row("No school")).toBeInViewport({ ratio: 1 });
      await expect(tablet.getByRole("separator", { name: HOME_COPY.nowLine("10:30 AM") })).toBeInViewport({ ratio: 1 });
      await expect(row("Timed 3")).toBeInViewport({ ratio: 1 });
      // A finished event is whole or out of view, never a sliver under the all-day row.
      const cut = () =>
        region(tablet, HOME_COPY.todayHeading).evaluate((column) => {
          const { top } = column.getBoundingClientRect();
          return [...column.querySelectorAll("[data-event-row]")]
            .map((el) => el.getBoundingClientRect())
            .filter((box) => box.top < top - 1 && box.bottom > top + 1).length;
        });
      await expect.poll(cut).toBe(0);
      await context.close();
    });
  }
});

test("once nothing is left today, all-day events use the empty space", async ({ page, browser }, testInfo) => {
  test.skip(testInfo.project.name === "phone", "On a phone the page scrolls");
  test.setTimeout(90_000);
  const adult = await registerAndConfirm(page, "display-evening");
  await createFamily(page, { familyName: "The Evening Family", colorName: COLOR_NAMES.blue });
  const titles = ["No school", "Grandma visits", "Bake sale", "Library books due", "Picture day"];
  await insertEvents(adult, titles.map(allDayToday));
  const link = await createDisplayLink(page, "Kitchen");
  const openAt = async (viewport: { width: number; height: number }) => {
    const { context, tablet } = await openTablet(browser, testInfo, viewport);
    await startClockAt(tablet, localDateTimeToUtc(today(), "21:00", ZONE));
    await tablet.goto(link);
    await expect(tablet.getByText(DISPLAY_COPY.nothingElseToday)).toBeInViewport({ ratio: 1 });
    await expect(tablet.getByText(DISPLAY_COPY.moreBelow)).toHaveCount(0);
    const line = tablet.getByRole("separator", { name: HOME_COPY.nowLine("9:00 PM") });
    return { context, tablet, line };
  };
  for (const viewport of [{ width: 1280, height: 800 }, { width: 1920, height: 1200 }]) {
    await test.step(`${viewport.width}x${viewport.height}`, async () => {
      const { context, tablet, line } = await openAt(viewport);
      for (const title of titles) {
        await expect(tablet.locator("[data-event-row]").filter({ hasText: title })).toBeInViewport({ ratio: 1 });
      }
      await expect(line).toBeInViewport({ ratio: 1 });
      await expect(tablet.getByText(/more all day/)).toHaveCount(0);
      await context.close();
    });
  }
  await test.step("after a busy day, the now line still stays in view", async () => {
    const times = Array.from({ length: 10 }, (_, i) => `${String(i + 8).padStart(2, "0")}:00`);
    await insertEvents(adult, times.map((time, i) => at(`Timed ${i + 1}`, "family", 0, time)));
    const { context, tablet, line } = await openAt({ width: 1280, height: 800 });
    await expect(line).toBeInViewport({ ratio: 1 });
    await expect(tablet.getByText(DISPLAY_COPY.moreAllDay(3))).toBeInViewport({ ratio: 1 });
    await context.close();
  });
});

/** `count` hour-long Family events today, "Timed 1" and so on, `every` hours apart. */
const timedToday = (count: number, firstHour: number, every = 1) =>
  Array.from({ length: count }, (_, i) =>
    at(`Timed ${i + 1}`, "family", 0, `${String(firstHour + i * every).padStart(2, "0")}:00`),
  );
const allDaysToday = (count: number) => Array.from({ length: count }, (_, i) => allDayToday(`All day ${i + 1}`));

const EVENING = { time: "21:00", clock: "9:00 PM" };
const MIDDAY = { time: "12:30", clock: "12:30 PM" };
/** `next`: the running event and the one after it; empty when nothing is left today. */
const DAYS: { name: string; now: typeof EVENING; events: () => NewEvent[]; next: string[] }[] = [
  { name: "3 finished", now: EVENING, events: () => timedToday(3, 8), next: [] },
  { name: "4 finished", now: EVENING, events: () => timedToday(4, 8), next: [] },
  { name: "1 all-day, 3 finished", now: EVENING, events: () => [...allDaysToday(1), ...timedToday(3, 8)], next: [] },
  { name: "5 all-day", now: EVENING, events: () => allDaysToday(5), next: [] },
  { name: "5 all-day, 1 finished", now: EVENING, events: () => [...allDaysToday(5), ...timedToday(1, 8)], next: [] },
  {
    name: "2 all-day, 12 timed, at midday",
    now: MIDDAY,
    events: () => [...allDaysToday(2), ...timedToday(12, 0, 2)],
    next: ["Timed 7", "Timed 8"],
  },
  { name: "an empty day", now: EVENING, events: () => [], next: [] },
];

test("on every kind of day, Today says what is left and never points at nothing", async ({ page, browser }, testInfo) => {
  test.skip(testInfo.project.name === "phone", "On a phone the page scrolls");
  test.setTimeout(180_000);
  // Soft, so one kind of day that breaks a rule does not hide the others.
  const softly = expect.configure({ soft: true });
  const adult = await registerAndConfirm(page, "display-days");
  await createFamily(page, { familyName: "The Many Days Family", colorName: COLOR_NAMES.blue });
  const link = await createDisplayLink(page, "Kitchen");
  for (const day of DAYS) {
    const events = day.events();
    await deleteAllEvents(adult);
    await insertEvents(adult, events);
    for (const viewport of [{ width: 1280, height: 800 }, { width: 1920, height: 1200 }]) {
      await test.step(`${day.name}, ${viewport.width}x${viewport.height}`, async () => {
        const { context, tablet } = await openTablet(browser, testInfo, viewport);
        await startClockAt(tablet, localDateTimeToUtc(today(), day.now.time, ZONE));
        await tablet.goto(link);
        const todayRegion = region(tablet, HOME_COPY.todayHeading);
        const rows = tablet.locator("[data-event-row]");
        await expect(todayRegion).toBeVisible();
        await expect(rows).toHaveCount(events.length);

        await softly(tablet.getByRole("separator", { name: HOME_COPY.nowLine(day.now.clock) })).toBeInViewport({ ratio: 1 });
        for (const title of day.next) {
          await softly(rows.filter({ has: tablet.getByText(title, { exact: true }) })).toBeInViewport({ ratio: 1 });
        }

        // An empty day has its own words.
        const ending = day.next.length > 0 ? null : events.length > 0 ? DISPLAY_COPY.nothingElseToday : HOME_COPY.noEventsToday;
        for (const words of [DISPLAY_COPY.nothingElseToday, HOME_COPY.noEventsToday]) {
          const text = tablet.getByText(words, { exact: true });
          if (words === ending) await softly(text).toBeInViewport({ ratio: 1 });
          else await softly(text).toHaveCount(0);
        }

        const rowsBelow = await todayRegion.evaluate((column) => {
          const { bottom } = column.getBoundingClientRect();
          return [...column.querySelectorAll("[data-event-row]")].filter(
            (row) => row.getBoundingClientRect().bottom > bottom + 2,
          ).length;
        });
        // Next 7 days is empty here, so the words can only be about Today.
        await softly(tablet.getByText(DISPLAY_COPY.moreBelow)).toHaveCount(rowsBelow > 0 ? 1 : 0);
        await context.close();
      });
    }
  }
});

test("the display fits the screen and keeps all-day events and the now line in view", async ({ page, browser }, testInfo) => {
  test.setTimeout(90_000);
  const adult = await registerAndConfirm(page, "display-layout");
  await createFamily(page, { familyName: "The Layout Family", colorName: COLOR_NAMES.blue });
  const mia = await addChild(adult, { name: "Mia", color: "#16a34a" });
  const hours = Array.from({ length: 12 }, (_, i) => `${String(i * 2).padStart(2, "0")}:00`);
  await insertEvents(adult, [
    ...hours.map((time, i) => at(`Today ${i + 1}`, "family", 0, time, i % 2 ? [mia] : [])),
    at("Tomorrow", "family", 1, "12:00"),
    // Two fit above the scrolling column; the third is what the "more" line is for.
    ...["No school", "Grandma visits", "Bake sale"].map(allDayToday),
  ]);
  const link = await createDisplayLink(page, "Kitchen");

  const phone = testInfo.project.name === "phone";
  const sizes = phone ? [{ width: 390, height: 844 }] : [{ width: 1280, height: 800 }, { width: 1920, height: 1200 }];
  for (const viewport of sizes) {
    await test.step(`${viewport.width}x${viewport.height}`, async () => {
      const { context, tablet } = await openTablet(browser, testInfo, viewport);
      // 10:30 today, so there is always a past, a now and a later.
      await startClockAt(tablet, localDateTimeToUtc(today(), "10:30", ZONE));
      await tablet.goto(link);
      const todayRegion = region(tablet, HOME_COPY.todayHeading);
      const upcoming = region(tablet, HOME_COPY.upcomingHeading);
      await expect(todayRegion.getByText("Today 6", { exact: true })).toBeAttached();
      // Also proves that the moved clock keeps dates right (helpers/clock.ts).
      await expect(upcoming.getByRole("heading", { name: dayLabel(addDays(today(), 1)) })).toBeAttached();
      await expectNoSidewaysScroll(tablet);
      const [left, right] = [await todayRegion.boundingBox(), await upcoming.boundingBox()];
      if (!left || !right) throw new Error("A column is not on the page");

      if (phone) {
        // Stacked, and the page scrolls, so no all-day event needs a "more" line.
        for (const title of ["No school", "Grandma visits", "Bake sale"]) {
          await expect(tablet.getByText(title)).toBeAttached();
        }
        await expect(tablet.getByText(DISPLAY_COPY.moreAllDay(1))).toHaveCount(0);
        expect(right.y).toBeGreaterThan(left.y + left.height - 1);
      } else {
        expect(right.x).toBeGreaterThan(left.x + left.width - 1);
        const pageScrolls = await tablet.evaluate(
          () => document.documentElement.scrollHeight > document.documentElement.clientHeight,
        );
        expect(pageScrolls).toBe(false);
        await expect(tablet.getByRole("separator", { name: HOME_COPY.nowLine("10:30 AM") })).toBeInViewport({ ratio: 1 });
        const row = (title: string) => tablet.locator("[data-event-row]").filter({ hasText: title });
        const allDay = tablet.locator("[data-event-row]").filter({ hasText: EVENT_COPY.allDay });
        await expect(allDay).toHaveCount(3);
        for (const pinned of [allDay.nth(0), allDay.nth(1)]) await expect(pinned).toBeInViewport({ ratio: 1 });
        await expect(tablet.getByText(DISPLAY_COPY.moreAllDay(1))).toBeInViewport({ ratio: 1 });
        await expect(row("Today 7")).toBeInViewport({ ratio: 1 });
        await expect(tablet.getByText(DISPLAY_COPY.moreBelow)).toBeVisible();
        await expect(tablet.getByText(DISPLAY_COPY.familyOnly)).toBeInViewport({ ratio: 1 });
      }
      await context.close();
    });
  }
});

/** How many of the next 7 days, from tomorrow on, show their heading and first row in full. */
const daysInView = (page: Page) =>
  region(page, HOME_COPY.upcomingHeading).evaluate((column) => {
    const { top, bottom } = column.getBoundingClientRect();
    const whole = (element: Element | null) => {
      const box = element?.getBoundingClientRect();
      return !!box && box.top >= top - 0.5 && box.bottom <= bottom + 0.5;
    };
    const days = [...column.querySelectorAll("section")];
    const first = days.findIndex((day) => !whole(day.querySelector("h3")) || !whole(day.querySelector("[data-event-row]")));
    return first === -1 ? days.length : first;
  });

/** What the browser draws of a title and its time. */
const measure = (row: Locator, title: string) =>
  row.evaluate((card, text) => {
    const spans = [...card.querySelectorAll("span")];
    const name = spans.find((span) => span.textContent === text)!;
    const time = spans.find((span) => span.children.length === 0 && / [AP]M/.test(span.textContent ?? ""))!;
    return {
      clamp: getComputedStyle(name).webkitLineClamp,
      cut: name.scrollHeight > name.clientHeight + 1,
      timeBelow: time.getBoundingClientRect().top >= name.getBoundingClientRect().bottom - 1,
      timeLines: time.getBoundingClientRect().height / parseFloat(getComputedStyle(time).lineHeight),
    };
  }, title);

// #140: the wall display's "Next 7 days" showed about 2 days; nobody scrolls a tablet on a wall.
test("Next 7 days shows most of the week, and cuts no title", async ({ page, browser }, testInfo) => {
  test.setTimeout(120_000);
  const adult = await registerAndConfirm(page, "display-week");
  await createFamily(page, { familyName: "The Week Family", colorName: COLOR_NAMES.blue });
  const members = [];
  for (const [name, color] of [["Mia", "#16a34a"], ["Noah", "#dc2626"], ["Ava", "#9333ea"]]) {
    members.push(await addChild(adult, { name, color }));
  }
  const link = await createDisplayLink(page, "Kitchen");
  const long = "Grandma and Grandpa visit from Alabama";
  const week = [1, 2, 3, 4, 5, 6, 7];
  const titles = ["Piano", "Dentist", "Soccer", "Book club", "Library", "Swim", "Choir"];
  const open = async (viewport: { width: number; height: number } | null | undefined) => {
    const { context, tablet } = await openTablet(browser, testInfo, viewport);
    await startClockAt(tablet, localDateTimeToUtc(today(), "10:30", ZONE));
    await tablet.goto(link);
    await expect(region(tablet, HOME_COPY.upcomingHeading)).toBeVisible();
    return { context, tablet };
  };
  const phone = testInfo.project.name === "phone";
  const sizes = [
    { width: 1280, height: 800, days: 4 },
    { width: 1920, height: 1200, days: 5 },
  ];
  const range = { start: addDays(today(), 1), end: addDays(today(), 7) };
  const { startTime, endTime } = toAllDayRange(range.start, range.end);
  const weekLong: NewEvent[] = [{ title: "School break", visibility: "family", start: startTime, end: endTime, allDay: true }];
  const daily = week.map((day, i) => at(titles[i], "family", day, "10:00"));

  if (!phone) {
    for (const [name, events] of [["one timed event a day", daily], ["a week-long event", weekLong]] as const) {
      await deleteAllEvents(adult);
      await insertEvents(adult, events);
      for (const size of sizes) {
        await test.step(`${name}, ${size.width}x${size.height}`, async () => {
          const { context, tablet } = await open(size);
          await expect(tablet.locator("[data-event-row]")).toHaveCount(7);
          await expect.poll(() => daysInView(tablet)).toBeGreaterThanOrEqual(size.days);
          await expect(tablet.getByText(DISPLAY_COPY.moreBelow)).toBeVisible();
          await expectNoSidewaysScroll(tablet);
          await context.close();
        });
      }
    }
  }

  await deleteAllEvents(adult);
  await insertEvents(adult, [at("Piano", "family", 1, "10:00"), at(long, "family", 2, "10:00", members)]);
  for (const size of phone ? [testInfo.project.use.viewport] : sizes) {
    await test.step(`a long title, ${size?.width}x${size?.height}`, async () => {
      const { context, tablet } = await open(size);
      const row = (title: string) => tablet.locator("[data-event-row]").filter({ hasText: title });
      const short = await measure(row("Piano"), "Piano");
      const full = await measure(row(long), long);
      expect(full).toMatchObject({ clamp: "none", cut: false, timeBelow: true });
      if (phone) {
        expect(short.timeBelow).toBe(true);
      } else {
        // The range stands beside a short title, in two lines and never three.
        expect(short.timeBelow).toBe(false);
        expect(short.timeLines).toBeLessThanOrEqual(2.1);
      }
      await expectNoSidewaysScroll(tablet);
      await context.close();
    });
  }
});
