// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio, readableTextColor } from "@/lib/colors/contrast";
import { MEMBER_COLORS, NEUTRAL_EVENT_COLOR } from "@/lib/colors/palette";
import { CONTRAST_PAIRS, MAX_PRIMARY_CHROMA, REQUIRED_TOKENS } from "./contrast-pairs";
import { readCustomProperties } from "./css-tokens";
import { oklchToHex, parseOklch } from "./oklch";

// The CSS is the only copy of the token values: read it, never a duplicate in TS.
const CSS = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
const ROOT = readCustomProperties(CSS, ":root");
const THEME = readCustomProperties(CSS, "@theme");

function tokenHex(name: string): string {
  const value = ROOT.get(name);
  if (!value) throw new Error(`${name} is not defined in :root`);
  const { l, c, h } = parseOklch(value);
  return oklchToHex(l, c, h);
}

describe("globals.css tokens", () => {
  it.each(REQUIRED_TOKENS)("defines %s in :root", (name) => {
    expect(ROOT.has(name)).toBe(true);
  });

  it("is light mode only: no .dark block, no dark variant and no chart tokens", () => {
    expect(CSS).not.toMatch(/\.dark\b/);
    expect(CSS).not.toMatch(/@custom-variant\s+dark/);
    expect(CSS).not.toMatch(/--(color-)?chart-/);
  });

  it("writes every color token in OKLCH", () => {
    for (const [name, value] of ROOT) {
      if (/^(oklch|#|rgb|hsl)/.test(value)) {
        expect(value, name).toMatch(/^oklch\(/);
      }
    }
  });

  it("keeps the accent achromatic ink, so it is never mistaken for a member color (D-13, D-17)", () => {
    const { c } = parseOklch(ROOT.get("--primary") ?? "");
    expect(c).toBeLessThanOrEqual(MAX_PRIMARY_CHROMA);
  });

  it("has exactly two radius values; every other radius step is reset", () => {
    const radii = [...THEME].filter(([name, value]) => name.startsWith("--radius-") && value !== "initial");
    expect(radii.map(([name]) => name).sort()).toEqual(["--radius-control", "--radius-panel"]);
    expect(THEME.get("--radius-*")).toBe("initial");
  });
});

describe("WCAG AA contrast of the token pairs the app uses", () => {
  it.each(CONTRAST_PAIRS)("$fg on $bg is at least $min:1 ($why)", ({ fg, bg, min }) => {
    expect(contrastRatio(tokenHex(fg), tokenHex(bg))).toBeGreaterThanOrEqual(min);
  });
});

describe("text on the member colors (D-13) and the unassigned gray (CAL-6)", () => {
  const colors = [...MEMBER_COLORS.map((color) => [color.id, color.hex]), ["gray", NEUTRAL_EVENT_COLOR]];
  it.each(colors)("readable text on %s (%s) is at least 4.5:1", (_id, hex) => {
    expect(contrastRatio(readableTextColor(hex), hex)).toBeGreaterThanOrEqual(4.5);
  });
});
