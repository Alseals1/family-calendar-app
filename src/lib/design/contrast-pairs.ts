/** WCAG 2.2 AA minimums. */
export const AA_TEXT = 4.5;
export const AA_NON_TEXT = 3;

/** The accent is the steel blue of the Night Calendar look (D-30). Its OKLCH chroma stays at or below this in both modes; the member colors are data, not the accent. */
export const MAX_PRIMARY_CHROMA = 0.11;

/** A foreground token drawn on a background token somewhere in the app, and the ratio it needs. */
export type ContrastPair = { fg: string; bg: string; min: number; why: string };

/**
 * Every text/background and control/background pair the app uses, by `:root` token name.
 * `src/lib/design/contrast.test.ts` checks each against `globals.css`, in light and in dark mode.
 * Add a pair when a component puts a token on a background it was not on before.
 */
export const CONTRAST_PAIRS: ContrastPair[] = [
  { fg: "--foreground", bg: "--background", min: AA_TEXT, why: "body text on the page" },
  { fg: "--foreground", bg: "--surface", min: AA_TEXT, why: "text in dialogs, sheets and inputs" },
  { fg: "--foreground", bg: "--muted", min: AA_TEXT, why: "text on a sunken well" },
  { fg: "--foreground", bg: "--accent", min: AA_TEXT, why: "text on the hover tint" },
  { fg: "--card-foreground", bg: "--card", min: AA_TEXT, why: "card text" },
  { fg: "--popover-foreground", bg: "--popover", min: AA_TEXT, why: "toast and popover text" },
  { fg: "--secondary-foreground", bg: "--secondary", min: AA_TEXT, why: "secondary text" },
  { fg: "--secondary-foreground", bg: "--background", min: AA_TEXT, why: "secondary ink on the page" },
  { fg: "--foreground", bg: "--hatch", min: AA_TEXT, why: "text on the private hatch" },
  { fg: "--muted-foreground", bg: "--hatch", min: AA_TEXT, why: "meta text on the private hatch" },
  { fg: "--accent-foreground", bg: "--accent", min: AA_TEXT, why: "hovered outline and ghost items" },
  { fg: "--muted-foreground", bg: "--background", min: AA_TEXT, why: "meta text on the page" },
  { fg: "--muted-foreground", bg: "--surface", min: AA_TEXT, why: "meta text in dialogs, placeholders" },
  { fg: "--muted-foreground", bg: "--muted", min: AA_TEXT, why: "meta text on a sunken well" },
  { fg: "--muted-foreground", bg: "--accent", min: AA_TEXT, why: "a hovered inactive nav item" },
  { fg: "--sidebar-foreground", bg: "--sidebar", min: AA_TEXT, why: "sidebar text" },
  { fg: "--sidebar-accent-foreground", bg: "--sidebar-accent", min: AA_TEXT, why: "the active sidebar item" },
  { fg: "--primary-foreground", bg: "--primary", min: AA_TEXT, why: "the primary button and today disc" },
  { fg: "--primary-foreground", bg: "--primary-hover", min: AA_TEXT, why: "a hovered primary button" },
  { fg: "--destructive-foreground", bg: "--destructive", min: AA_TEXT, why: "the destructive button" },
  { fg: "--destructive", bg: "--background", min: AA_TEXT, why: "error text on the page" },
  { fg: "--destructive", bg: "--surface", min: AA_TEXT, why: "error text in a dialog" },
  { fg: "--destructive", bg: "--destructive-surface", min: AA_TEXT, why: "an error toast" },
  { fg: "--success", bg: "--background", min: AA_TEXT, why: "success text on the page" },
  { fg: "--success", bg: "--success-surface", min: AA_TEXT, why: "a success toast" },
  { fg: "--warning", bg: "--background", min: AA_TEXT, why: "warning text on the page" },
  { fg: "--warning", bg: "--warning-surface", min: AA_TEXT, why: "a warning toast" },
  { fg: "--success", bg: "--surface", min: AA_TEXT, why: "success text in a dialog or card" },
  { fg: "--warning", bg: "--surface", min: AA_TEXT, why: "warning text in a dialog or card" },
  { fg: "--input", bg: "--background", min: AA_NON_TEXT, why: "a control border on the page" },
  { fg: "--input", bg: "--surface", min: AA_NON_TEXT, why: "a control border in a dialog" },
  { fg: "--ring", bg: "--background", min: AA_NON_TEXT, why: "the focus ring on the page" },
  { fg: "--ring", bg: "--surface", min: AA_NON_TEXT, why: "the focus ring in a dialog" },
  { fg: "--ring", bg: "--muted", min: AA_NON_TEXT, why: "the focus ring on a sunken well" },
  { fg: "--ring", bg: "--accent", min: AA_NON_TEXT, why: "the focus ring on a hovered or selected item" },
  { fg: "--primary", bg: "--background", min: AA_NON_TEXT, why: "a filled control or rule on the page" },
];

/** The roles DESIGN.md names; each must exist in `:root`. */
export const REQUIRED_TOKENS = [
  "--background",
  "--surface",
  "--accent",
  "--sunken",
  "--muted",
  "--foreground",
  "--secondary-foreground",
  "--muted-foreground",
  "--border",
  "--input",
  "--primary",
  "--primary-hover",
  "--primary-foreground",
  "--ring",
  "--hatch",
  "--scrim",
  "--float-shadow",
  "--success",
  "--success-surface",
  "--warning",
  "--warning-surface",
  "--destructive",
  "--destructive-foreground",
  "--destructive-surface",
  "--icon-stroke",
  "--duration-fast",
  "--duration-normal",
  "--ease-out",
  "--ease-exit",
];

/**
 * Every role the DESIGN.md "Dark" table sets, plus the dark message surfaces, the scrim and the
 * floating shadow. Each must have its own value in the `prefers-color-scheme: dark` block.
 */
export const DARK_OVERRIDDEN_TOKENS = [
  "--background",
  "--surface",
  "--accent",
  "--foreground",
  "--secondary-foreground",
  "--muted-foreground",
  "--border",
  "--input",
  "--primary",
  "--primary-hover",
  "--primary-foreground",
  "--ring",
  "--hatch",
  "--success",
  "--success-surface",
  "--warning",
  "--warning-surface",
  "--destructive",
  "--destructive-surface",
  "--scrim",
  "--float-shadow",
];

/** The backgrounds a member-color mark (bar, dot, cap) sits on, checked at 3:1 in dark mode. */
export const MEMBER_MARK_BACKGROUNDS_DARK = ["--background", "--surface"];
