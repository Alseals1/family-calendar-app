import { describe, expect, it } from "vitest";
import { oklchToHex, parseOklch } from "./oklch";

function channels(hex: string): number[] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}

describe("parseOklch", () => {
  it("reads lightness, chroma and hue", () => {
    expect(parseOklch("oklch(0.985 0.004 85)")).toEqual({ l: 0.985, c: 0.004, h: 85 });
  });

  it("accepts a percentage lightness", () => {
    expect(parseOklch("oklch(98.5% 0.004 85)")).toEqual({ l: 0.985, c: 0.004, h: 85 });
  });

  it("tolerates extra whitespace", () => {
    expect(parseOklch("  oklch( 1  0  0 ) ")).toEqual({ l: 1, c: 0, h: 0 });
  });

  it("rejects an alpha value: a token must be opaque to have a contrast ratio", () => {
    expect(() => parseOklch("oklch(1 0 0 / 10%)")).toThrow();
  });

  it.each(["", "#ffffff", "rgb(0 0 0)", "oklch(1 0)", "oklch(a b c)"])("rejects %j", (bad) => {
    expect(() => parseOklch(bad)).toThrow();
  });
});

describe("oklchToHex", () => {
  it("maps white and black exactly", () => {
    expect(oklchToHex(1, 0, 0)).toBe("#ffffff");
    expect(oklchToHex(0, 0, 0)).toBe("#000000");
  });

  it("maps the OKLCH value of sRGB red to within 1 per channel of #ff0000", () => {
    const [r, g, b] = channels(oklchToHex(0.6279, 0.2577, 29.23));
    expect(Math.abs(r - 255)).toBeLessThanOrEqual(1);
    expect(g).toBeLessThanOrEqual(1);
    expect(b).toBeLessThanOrEqual(1);
  });

  it("clips an out-of-gamut color into #rrggbb instead of overflowing", () => {
    expect(oklchToHex(0.7, 0.4, 145)).toMatch(/^#[0-9a-f]{6}$/);
  });
});
