// @vitest-environment node
// Night Calendar (D-30): the values DESIGN.md "Night Calendar" sets, checked against the CSS and the layout.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { MAX_PRIMARY_CHROMA } from "./contrast-pairs";
import { readCustomProperties, readThemeTokens } from "./css-tokens";

const CSS = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
const LAYOUT = readFileSync(join(process.cwd(), "src/app/layout.tsx"), "utf8");
const { light: LIGHT, dark: DARK } = readThemeTokens(CSS);
const THEME = readCustomProperties(CSS, "@theme");

describe("Night Calendar palette (D-30)", () => {
  it("the dark page is the near-black slate of the reference", () => {
    expect(DARK.get("--background")).toBe("oklch(0.136 0.007 285.5)");
  });

  it("the dark accent is the steel blue, lifted for dark mode", () => {
    expect(DARK.get("--primary")).toBe("oklch(0.679 0.103 253.7)");
    expect(DARK.get("--primary-foreground")).toBe("oklch(0.136 0.007 285.5)");
  });

  it("the light accent is the steel blue of the reference, with white text on it", () => {
    expect(LIGHT.get("--primary")).toBe("oklch(0.45 0.096 253.2)");
    expect(LIGHT.get("--primary-foreground")).toBe("oklch(1 0 0)");
  });

  it("the accent limit allows the steel blue (D-30 replaces the achromatic rule of D-28)", () => {
    expect(MAX_PRIMARY_CHROMA).toBeGreaterThanOrEqual(0.103);
  });
});

describe("Night Calendar shape (D-30)", () => {
  it("cards and inputs use the 0.75 rem control radius", () => {
    expect(THEME.get("--radius-control")).toBe("0.75rem");
  });

  it("sheets and dialogs use the 1.5 rem panel radius", () => {
    expect(THEME.get("--radius-panel")).toBe("1.5rem");
  });
});

describe("Night Calendar type (D-30)", () => {
  it("loads Michroma through next/font/google as the display face", () => {
    expect(LAYOUT).toMatch(/import\s*\{[^}]*\bMichroma\b[^}]*\}\s*from\s*"next\/font\/google"/);
    expect(LAYOUT).toContain('variable: "--font-michroma"');
  });

  it("exposes the display face through the font-display-date utility only", () => {
    expect(CSS).toMatch(/@utility font-display-date\s*\{[^}]*var\(--font-display\)/);
    expect(CSS).toContain("--font-display: var(--font-michroma)");
  });
});
