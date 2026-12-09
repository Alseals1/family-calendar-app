// @vitest-environment node
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { contrastRatio, readableTextColor } from "@/lib/colors/contrast";
import { MEMBER_COLORS, NEUTRAL_EVENT_COLOR } from "@/lib/colors/palette";
import {
  AA_NON_TEXT,
  CONTRAST_PAIRS,
  DARK_OVERRIDDEN_TOKENS,
  MAX_PRIMARY_CHROMA,
  MEMBER_MARK_BACKGROUNDS_DARK,
  REQUIRED_TOKENS,
} from "./contrast-pairs";
import { readCustomProperties, readThemeTokens } from "./css-tokens";
import { oklchToHex, parseOklch } from "./oklch";

// The CSS is the only copy of the token values: read it, never a duplicate in TS.
const CSS = readFileSync(join(process.cwd(), "src/app/globals.css"), "utf8");
const { light: LIGHT, dark: DARK } = readThemeTokens(CSS);
const THEME = readCustomProperties(CSS, "@theme");
const MODES = [
  ["light", LIGHT],
  ["dark", DARK],
] as const;

function tokenHex(tokens: Map<string, string>, name: string): string {
  const value = tokens.get(name);
  if (!value) throw new Error(`${name} is not defined in :root`);
  const { l, c, h } = parseOklch(value);
  return oklchToHex(l, c, h);
}

describe("globals.css tokens", () => {
  it.each(REQUIRED_TOKENS)("defines %s in :root", (name) => {
    expect(LIGHT.has(name)).toBe(true);
  });

  it("has a dark block that follows the device, and no .dark class, dark variant or chart tokens", () => {
    expect(CSS).toMatch(/@media\s*\(prefers-color-scheme:\s*dark\)\s*\{\s*:root\s*\{/);
    expect(CSS).toMatch(/color-scheme:\s*light dark/);
    expect(CSS).not.toMatch(/\.dark\b/);
    expect(CSS).not.toMatch(/@custom-variant\s+dark/);
    expect(CSS).not.toMatch(/--(color-)?chart-/);
  });

  it.each(DARK_OVERRIDDEN_TOKENS)("overrides %s in dark mode", (name) => {
    expect(DARK.get(name)).toBeDefined();
    expect(DARK.get(name)).not.toBe(LIGHT.get(name));
  });

  it.each(MODES)("writes every color token in OKLCH (%s)", (_mode, tokens) => {
    for (const [name, value] of tokens) {
      if (/^(oklch|#|rgb|hsl)/.test(value)) {
        expect(value, name).toMatch(/^oklch\(/);
      }
    }
  });

  it.each(MODES)(
    "keeps the accent achromatic, so it is never mistaken for a member color (D-13, D-28) (%s)",
    (_mode, tokens) => {
      const { c } = parseOklch(tokens.get("--primary") ?? "");
      expect(c).toBeLessThanOrEqual(MAX_PRIMARY_CHROMA);
    },
  );

  it("drops the floating shadow in dark mode", () => {
    expect(LIGHT.get("--float-shadow")).toMatch(/oklch\(/);
    expect(DARK.get("--float-shadow")).toBe("none");
  });

  it("has exactly two radius values; every other radius step is reset", () => {
    const radii = [...THEME].filter(([name, value]) => name.startsWith("--radius-") && value !== "initial");
    expect(radii.map(([name]) => name).sort()).toEqual(["--radius-control", "--radius-panel"]);
    expect(THEME.get("--radius-*")).toBe("initial");
  });
});

describe.each(MODES)("WCAG AA contrast of the token pairs the app uses (%s)", (_mode, tokens) => {
  it.each(CONTRAST_PAIRS)("$fg on $bg is at least $min:1 ($why)", ({ fg, bg, min }) => {
    expect(contrastRatio(tokenHex(tokens, fg), tokenHex(tokens, bg))).toBeGreaterThanOrEqual(min);
  });
});

const EVENT_COLORS = [...MEMBER_COLORS.map((color) => [color.id, color.hex]), ["gray", NEUTRAL_EVENT_COLOR]];

/*
 * Member colors as marks (bars, dots, caps) are asserted in dark mode only. In light mode D-13
 * amber is 2.9:1 on white and 2.8:1 on the page, but a mark never carries meaning alone: a name or
 * initial always sits beside it, so WCAG 1.4.11 does not ask for 3:1. D-13 is Decided and
 * unchanged; DESIGN.md records this. On the dark page and surface every color is 3:1 or more.
 */
describe("member colors (D-13) and the unassigned gray (CAL-6) as marks in dark mode", () => {
  const cases = EVENT_COLORS.flatMap(([id, hex]) => MEMBER_MARK_BACKGROUNDS_DARK.map((bg) => [id, hex, bg]));
  it.each(cases)("%s (%s) on %s is at least 3:1", (_id, hex, bg) => {
    expect(contrastRatio(hex, tokenHex(DARK, bg))).toBeGreaterThanOrEqual(AA_NON_TEXT);
  });
});

describe("text on the member colors (D-13) and the unassigned gray (CAL-6)", () => {
  it.each(EVENT_COLORS)("readable text on %s (%s) is at least 4.5:1", (_id, hex) => {
    expect(contrastRatio(readableTextColor(hex), hex)).toBeGreaterThanOrEqual(4.5);
  });
});
