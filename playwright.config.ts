import { createECDH } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";

// Port 3100, never reused: several agents share one machine, and reusing
// whatever already listens on a port could test another worktree's server.
// A busy port fails loudly; set E2E_PORT to pick another.
const port = Number(process.env.E2E_PORT ?? 3100);
// T23 (#78): the made-up feed for calendar-feeds.spec.ts. The app opens exactly this origin
// through the test-only CALENDAR_FEED_TEST_ORIGIN, and only because the site URL is local.
const feedPort = Number(process.env.E2E_FEED_PORT ?? 3199);
export const FEED_ORIGIN = `http://127.0.0.1:${feedPort}`;

// T24 (#79): a new key pair for each run, so Settings offers reminders. Nothing is ever sent: the
// local database has no app address (private.reminder_config), and no test posts to a push service.
const pushKeys = createECDH("prime256v1");
pushKeys.generateKeys();
const PUSH_ENV = {
  PUSH_PUBLIC_KEY: pushKeys.getPublicKey().toString("base64url"),
  PUSH_PRIVATE_KEY: Buffer.concat([Buffer.alloc(32), pushKeys.getPrivateKey()]).subarray(-32).toString("base64url"),
};

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  // Playwright defaults to half the cores, which swamps a machine that also runs
  // the local Supabase stack and other agents. CI keeps the default.
  workers: process.env.CI ? undefined : 3,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI
    ? [["github"], ["html", { open: "never" }]]
    : "list",
  use: {
    baseURL: `http://localhost:${port}`,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "desktop",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
      },
    },
    {
      name: "phone",
      use: {
        browserName: "chromium",
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 3,
      },
    },
    // Dark mode (D-28) follows the device. Only the design, axe and screenshot suites run twice:
    // the tokens are the only thing that changes, and the light projects cover every behavior.
    {
      name: "desktop-dark",
      testMatch: /(a11y|design|design-screenshots)\.spec\.ts$/,
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
        colorScheme: "dark",
      },
    },
    {
      name: "phone-dark",
      testMatch: /(a11y|design|design-screenshots)\.spec\.ts$/,
      use: {
        browserName: "chromium",
        viewport: { width: 390, height: 844 },
        isMobile: true,
        hasTouch: true,
        deviceScaleFactor: 3,
        colorScheme: "dark",
      },
    },
  ],
  webServer: [
    {
      command: process.env.CI
        ? `npm run start -- -p ${port}`
        : `npm run dev -- -p ${port}`,
      url: `http://localhost:${port}`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: { CALENDAR_FEED_TEST_ORIGIN: FEED_ORIGIN, ...PUSH_ENV },
    },
    {
      command: `node e2e/helpers/feed-server.mjs ${feedPort}`,
      url: `${FEED_ORIGIN}/`,
      reuseExistingServer: false,
      timeout: 30_000,
    },
  ],
});
