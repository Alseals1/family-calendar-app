/** An OKLCH color: lightness 0..1, chroma 0..~0.4, hue in degrees. */
export type Oklch = { l: number; c: number; h: number };

const NUMBER = String.raw`[+-]?(?:\d+\.?\d*|\.\d+)`;
const OKLCH = new RegExp(String.raw`^\s*oklch\(\s*(${NUMBER})(%?)\s+(${NUMBER})\s+(${NUMBER})\s*\)\s*$`);

/**
 * Parses an opaque `oklch(L C H)` string, as the design tokens in `globals.css` are written.
 * L may be a number (0..1) or a percentage. An alpha part is refused: a translucent token has no
 * contrast ratio of its own.
 */
export function parseOklch(value: string): Oklch {
  const match = OKLCH.exec(value);
  if (!match) throw new Error(`Not an opaque oklch(L C H) color: ${value}`);
  const lightness = Number(match[1]);
  return {
    l: match[2] === "%" ? Math.round(lightness * 1000) / 100000 : lightness,
    c: Number(match[3]),
    h: Number(match[4]),
  };
}

function toSrgbChannel(linear: number): number {
  const clipped = Math.min(1, Math.max(0, linear));
  const encoded = clipped <= 0.0031308 ? 12.92 * clipped : 1.055 * clipped ** (1 / 2.4) - 0.055;
  return Math.round(encoded * 255);
}

/**
 * Converts OKLCH to a `#rrggbb` sRGB color (Björn Ottosson's OKLab matrices). A color outside the
 * sRGB gamut is clipped per channel, which is what a browser shows for it.
 */
export function oklchToHex(l: number, c: number, h: number): string {
  const hue = (h * Math.PI) / 180;
  const a = c * Math.cos(hue);
  const b = c * Math.sin(hue);

  const lCone = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const mCone = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const sCone = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;

  const red = 4.0767416621 * lCone - 3.3077115913 * mCone + 0.2309699292 * sCone;
  const green = -1.2684380046 * lCone + 2.6097574011 * mCone - 0.3413193965 * sCone;
  const blue = -0.0041960863 * lCone - 0.7034186147 * mCone + 1.707614701 * sCone;

  return `#${[red, green, blue].map((channel) => toSrgbChannel(channel).toString(16).padStart(2, "0")).join("")}`;
}
