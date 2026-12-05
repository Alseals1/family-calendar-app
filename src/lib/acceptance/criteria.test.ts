// @vitest-environment node
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { ACCEPTANCE_CRITERIA } from "./criteria";

const root = process.cwd();
const specSource = readdirSync(join(root, "e2e"))
  .filter((file) => file.endsWith(".spec.ts"))
  .map((file) => readFileSync(join(root, "e2e", file), "utf8"))
  .join("\n");

describe("PRD §8 acceptance criteria", () => {
  it("lists criteria 1 to 17 once each", () => {
    expect(ACCEPTANCE_CRITERIA.map((c) => c.id)).toEqual(Array.from({ length: 17 }, (_, i) => i + 1));
  });

  for (const criterion of ACCEPTANCE_CRITERIA) {
    if (criterion.levels.includes("e2e")) {
      it(`criterion ${criterion.id} has a Playwright test tagged @ac-${criterion.id}`, () => {
        expect(specSource).toMatch(new RegExp(`"@ac-${criterion.id}"`));
      });
    }
    for (const path of criterion.evidence.filter((e) => e.includes("/"))) {
      it(`criterion ${criterion.id} evidence exists: ${path}`, () => {
        expect(existsSync(join(root, path))).toBe(true);
      });
    }
  }

  it("criterion 17 is a manual check owned by T19", () => {
    const manual = ACCEPTANCE_CRITERIA.find((c) => c.id === 17);
    expect(manual?.levels).toEqual(["manual"]);
    expect(manual?.evidence).toEqual(["T19"]);
  });

  it("the Playwright config runs both viewports", () => {
    const config = readFileSync(join(root, "playwright.config.ts"), "utf8");
    expect(config).toContain("width: 1280, height: 800");
    expect(config).toContain("width: 390, height: 844");
  });
});
