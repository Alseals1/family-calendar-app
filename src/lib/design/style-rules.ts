/** One way a component can leave the design system in DESIGN.md. */
export type StyleRule = { id: string; pattern: RegExp; message: string };

export type StyleViolation = { file: string; line: number; rule: string; match: string };

/** A class token starts after whitespace, a quote, a backtick, a brace or a variant colon. */
const START = String.raw`(?<![\w-])`;
/** ...and ends before whitespace, a quote, a backtick or the end of the source. */
const END = String.raw`(?![\w-])`;

const PALETTE_HUES =
  "slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose";
const COLOR_UTILITIES =
  "bg|text|border(?:-[xytblrse])?|ring|ring-offset|outline|fill|stroke|from|via|to|divide|placeholder|accent|caret|decoration";
const RADIUS_SIDES = "t|b|l|r|s|e|tl|tr|bl|br|ss|se|es|ee";

/**
 * The rules `style-guard.test.ts` applies to every non-test `.ts`/`.tsx` file in a restyled folder.
 * Components use the tokens in `globals.css` through Tailwind's semantic classes; member colors
 * come from data (`src/lib/colors/palette.ts`), never from a literal.
 */
export const STYLE_RULES: StyleRule[] = [
  {
    id: "raw-hex",
    pattern: /#(?:[0-9a-fA-F]{8}|[0-9a-fA-F]{6}|[0-9a-fA-F]{3,4})(?![\w-])/g,
    message: "Use a color token, not a hex literal.",
  },
  {
    id: "color-function",
    pattern: /\b(?:rgba?|hsla?|oklch|oklab|lab|lch)\(/g,
    message: "Use a color token, not a color function literal.",
  },
  {
    id: "palette-class",
    pattern: new RegExp(
      String.raw`${START}(?:${COLOR_UTILITIES})-(?:white|black|(?:${PALETTE_HUES})-\d{2,3})(?:\/\d+)?${END}`,
      "g",
    ),
    message: "Use a semantic color class (bg-primary, text-muted-foreground, ...), not a palette class.",
  },
  {
    id: "arbitrary-px",
    pattern: /-\[[^\]\s]*\d+px[^\]\s]*\]/g,
    message: "Use the spacing and type scale, not an arbitrary px value.",
  },
  {
    id: "arbitrary-color",
    pattern: /-\[(?:#|rgba?\(|hsla?\(|oklch\(|color:)[^\]\s]*\]/g,
    message: "Use a color token, not an arbitrary color value.",
  },
  {
    id: "shadow",
    // `shadow-float` is the one exception: the + Event pill floats over scrolling content.
    pattern: new RegExp(String.raw`${START}(?!shadow-float${END})(?:drop-)?shadow(?:-[\w/\[\]().]+)?${END}`, "g"),
    message: "No shadows except shadow-float: surfaces are separated by a 1 px border (DESIGN.md, Shadow).",
  },
  {
    id: "display-font",
    pattern: new RegExp(String.raw`${START}font-(?:display|heading)${END}`, "g"),
    message: "Titles are Plus Jakarta Sans (font-sans, the default): there is no display font (D-28).",
  },
  {
    id: "dark-variant",
    pattern: new RegExp(String.raw`${START}dark:`, "g"),
    message: "Components never branch on the mode: the dark values live in the tokens (DESIGN.md, Dark mode).",
  },
  {
    id: "default-radius",
    pattern: new RegExp(
      String.raw`${START}rounded(?:-(?:${RADIUS_SIDES}))?(?:-(?!(?:control|panel|full|none)${END})[\w\[\].\/]+)?${END}`,
      "g",
    ),
    message: "Use rounded-control, rounded-panel, rounded-full or rounded-none (DESIGN.md, Radius).",
  },
  {
    id: "oversized-text",
    pattern: new RegExp(String.raw`${START}text-[4-9]xl${END}`, "g"),
    message: "The type scale stops at text-3xl (DESIGN.md, Type).",
  },
];

/** Files allowed to hold color literals: the data palette itself (D-13, CAL-6). */
const COLOR_LITERAL_FILES = new Set(["src/lib/colors/palette.ts"]);

/**
 * Blanks out comments while keeping line numbers, so an issue number such as `#123` or an old
 * value quoted in a comment is not taken for a style. Strings that contain `//` (URLs) are kept:
 * a line comment only counts at the start of a line or after whitespace.
 */
function blankComments(source: string): string {
  const keepNewlines = (text: string) => text.replace(/[^\n]/g, " ");
  return source
    .replace(/\/\*[\s\S]*?\*\//g, keepNewlines)
    .replace(/(^|\s)\/\/[^\n]*/g, (match, lead: string) => lead + keepNewlines(match.slice(lead.length)));
}

/** Every place in `source` that breaks a style rule, with its 1-based line. */
export function findStyleViolations(source: string, file: string): StyleViolation[] {
  const code = blankComments(source);
  const lineStarts = [0];
  for (let i = 0; i < code.length; i++) if (code[i] === "\n") lineStarts.push(i + 1);
  const lineOf = (index: number) => lineStarts.filter((start) => start <= index).length;

  return STYLE_RULES.flatMap((rule) => {
    if (COLOR_LITERAL_FILES.has(file) && (rule.id === "raw-hex" || rule.id === "color-function")) return [];
    return [...code.matchAll(rule.pattern)].map((match) => ({
      file,
      line: lineOf(match.index),
      rule: rule.id,
      match: match[0],
    }));
  });
}
