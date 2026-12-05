import AxeBuilder from "@axe-core/playwright";
import { expect, type Page } from "@playwright/test";

// WCAG 2.2 A and AA rules only (CLAUDE.md accessibility gate). Axe's best-practice rules are not run.
export const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] as const;

/**
 * Runs axe on the page as it is now and fails with every violation: rule id, impact, help text
 * and the first three selectors. Nothing is disabled. The only exclusion is Next's dev-only
 * error overlay (`nextjs-portal`), which `next dev` injects and `next start` never does.
 */
export async function expectNoA11yViolations(page: Page, label: string) {
  await page.evaluate(() => document.fonts.ready);
  const { violations } = await new AxeBuilder({ page })
    .withTags([...WCAG_TAGS])
    .exclude("nextjs-portal")
    .analyze();
  const report = violations.map((violation) => {
    const targets = violation.nodes
      .slice(0, 3)
      .map((node) => node.target.join(" "))
      .join(" | ");
    return `${violation.id} (${violation.impact}): ${violation.help} [${violation.nodes.length} node(s)] ${targets}`;
  });
  // Soft: one run lists every screen that fails, instead of stopping at the first. The test still fails.
  expect.soft(report, `axe violations on ${label}`).toEqual([]);
}
