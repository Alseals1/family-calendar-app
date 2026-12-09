# DESIGN.md - Family Calendar

The design source of truth (CLAUDE.md, "Design work"). The PRD wins on product rules, copy and scope; this file wins on look and feel. Tokens live in `src/app/globals.css`; if the CSS and this file drift, this file wins and the CSS is fixed. Written with the `frontend-design-deslop` skill for #54.

## Context (from discovery)

- Source: the direction is Decided as **D-17** in `docs/prd.md` section 11 (owner's answer on #54: "all recommended").
- Artifact type: mobile app (scheduling), a composite of onboarding/auth, a dense calendar view, forms and dialogs, and settings/admin lists.
- Positioning: utilitarian, warm. A consumer app built for trust, not for delight at all costs.
- Audience: two parents, mostly on phones, often in a hurry. Children appear only as color-coded profiles.
- Primary action: see what the family is doing today, and add an event fast.
- Adjectives: calm, warm, trustworthy, private, quick.
- Visual word translations:
  - calm -> low-chroma neutrals, one ink accent, 150 to 200 ms fades, nothing bounces.
  - warm -> a soft serif display face (Fraunces, `SOFT` 50), a warm-hued ink, a paper page (chroma 0.004, deliberately not cream).
  - trustworthy -> a hyperlegible humanist body face, body text at 16:1, one consistent focus ring.
  - private -> quiet chrome, no decorative color, nothing loud.
  - quick -> 44 px targets, the primary action is always the one ink-filled button, tight spacing inside a group.
- Aesthetic essence: ink, paper, people.
- Single-minded proposition: this is our family's paper planner, and the colors are us.
- Archetype: Caregiver.
- References: admire the printed month-to-a-page kitchen wall planner (a ruled grid, bold date numerals, a big month masthead, each person writing in their own marker color). We borrow its skeleton, not a texture or a mood. Avoid the stock shadcn look (neutral gray cards, indigo accent, soft shadows on everything).
- Mode: light only (Phase 1; dark mode is not in the PRD). Density: balanced. The calendar is dense; forms and settings get more air.
- Constraints: Next.js App Router, Tailwind v4, shadcn semantic tokens, lucide icons, Google Fonts through `next/font/google` only, no new packages. WCAG 2.2 AA is a gate. Works at 390x844 and 1280x800. The 8 member colors and the unassigned gray (D-13, CAL-6) and the exact visibility labels (PRD section 4) are fixed.

## Aesthetic

- Direction: "Wall Planner" (bespoke).
- Defining trait: ink and paper chrome, ruled lines instead of cards, and **color only ever means a person**. The app's own accent is achromatic warm ink, so it can never be mistaken for a member color.
- Signature move: **the planner masthead.** Every page title (the PageHeader h1, the auth, onboarding and invite titles, the calendar period title) is set in Fraunces over a 2 px ink rule that spans the content width, like the month header of a printed wall planner.

## Typography

- Display: Fraunces (variable) | source: Google Fonts via `next/font/google` | license: SIL OFL. Axes `opsz` (auto) and `SOFT` set to 50. Weights 500 and 600. Upright only. Used for h1 and page titles, the calendar period title, dialog titles, empty-state titles, section titles and the month-grid date numerals.
- Body: Atkinson Hyperlegible Next (variable) | source: Google Fonts via `next/font/google` | license: SIL OFL. Weights 400, 500, 600 and 700.
- Mono: none.
- CSS variables: `--font-fraunces` and `--font-atkinson` (set by next/font on `<html>`), projected as `--font-display` / `--font-heading` and `--font-sans`. `h1`, `h2` and `.font-display` use the display face.
- Scale: ratio 1.25 (Major Third), base 16 px. Tailwind's own steps are re-valued in `@theme`, so class names stay the same.

  | Class | Size | Line height | Use |
  | --- | --- | --- | --- |
  | `text-xs` | 12 px | 1.35 | chips, "+N more", tab labels |
  | `text-sm` | 14 px | 1.45 | labels, buttons, meta |
  | `text-base` | 16 px | 1.55 | body |
  | `text-lg` | 20 px | 1.35 | dialog, section, day and empty-state titles; the calendar period title below `sm` |
  | `text-xl` | 25 px | 1.2 | page title on phones; the calendar period title from `sm` |
  | `text-2xl` | 31.25 px | 1.15 | page title on desktop |
  | `text-3xl` | 39 px | 1.1 | calendar masthead on desktop only |

  `text-4xl` and larger are reset (`initial`) and banned by the style guard.
- Tracking: display -0.01em. Time ranges and date numerals use `tabular-nums`. Measure: body copy is capped at `max-w-sm` to `max-w-2xl` by the layout.
- Fraunces reads soft at small sizes, so it is used at `text-lg` and up, and for date numerals at `text-sm` with optical size auto.

## Color

- Strategy: the 8 member hues (blue, green, orange, purple, red, teal, pink, amber) cover most of the wheel, so any chromatic accent would sit next to one of them. The chrome is therefore achromatic: paper, ink, and rules. There is no indigo or violet anywhere. The only chromatic hues on screen are member colors (data) and the message colors (always with an icon and text).
- Distribution: about 70% paper and sunken, 25% ink text and rules, 5% or less ink fills.
- Palette (role, shadcn token -> OKLCH | hex). Ratios are WCAG 2.x, checked by `src/lib/design/contrast.test.ts`.
  - bg (`--background`): oklch(0.985 0.004 85) | #fbfaf7. Paper.
  - surface (`--surface`, `--card`, `--popover`, `--sidebar-accent`): oklch(1 0 0) | #ffffff. Dialogs, sheets, inputs, toasts, the active sidebar item.
  - sunken (`--sunken`, `--muted`, `--secondary`, `--sidebar`): oklch(0.955 0.006 85) | #f2f0ec. Wells, the sidebar, out-of-month cells.
  - hover tint (`--accent`): oklch(0.935 0.008 85) | #ece9e4.
  - fg (`--foreground`): oklch(0.23 0.02 55) | #241b14. Warm ink. 16.2:1 on bg, 16.9:1 on surface.
  - muted-fg (`--muted-foreground`): oklch(0.48 0.015 55) | #655c56. 6.3:1 on bg, 5.7:1 on sunken, 5.4:1 on the hover tint.
  - border (`--border`): oklch(0.885 0.008 85) | #dbd9d3. Separators and rules only (decorative, exempt from 3:1).
  - input border (`--input`): oklch(0.56 0.012 55) | #7a736e. 4.5:1 on bg, 4.7:1 on surface (needs 3:1).
  - accent (`--primary`): oklch(0.25 0.02 55) | #291f18. Ink: the primary button, the selected segment, the today disc. Chroma 0.04 or less by rule (tested).
  - accent hover (`--primary-hover`): oklch(0.34 0.02 55) | #40352e.
  - accent-fg (`--primary-foreground`): oklch(0.985 0.004 85) | #fbfaf7. 15.4:1 on primary, 11.4:1 on primary-hover.
  - ring (`--ring`): same as fg. 2 px outline, 2 px offset.
  - success: oklch(0.47 0.11 150) | #206b38 (6.3:1 on bg). Surface oklch(0.955 0.035 150) | #e0f7e4 (5.8:1).
  - warning: oklch(0.52 0.11 65) | #935a11 (5.4:1 on bg). Surface oklch(0.96 0.045 85) | #fff0d0 (5.0:1).
  - error (`--destructive`): oklch(0.51 0.19 27) | #ba1e20 (6.1:1 on bg, 6.4:1 on surface). Surface oklch(0.955 0.025 25) | #ffeae8 (5.5:1). Paper text on it (`--destructive-foreground`) is 6.1:1.
- Data colors (not tokens, never restyled): the 8 member colors and the gray `#6b7280` in `src/lib/colors/palette.ts`. Text on them is white or black by `readableTextColor`, at least 4.5:1 on each (tested).
- Dark mode: out of scope (Phase 1).

## Spacing, radius, shadow

- Spacing base: 4 px (`--spacing: 0.25rem`, Tailwind default, unchanged). Rhythm: 8 px within a group, 16 px between fields, 24 px between the header and content, 32 px between sections (40 px from `md` up).
- Radius (2 values): `--radius-control: 0.375rem` (buttons, inputs, chips, cells, segments, nav items) and `--radius-panel: 0.875rem` (dialogs, sheets, toasts, panels). Round things (avatars, swatches, the today disc) use `rounded-full` as a shape. Every other `--radius-*` is reset.
- Shadow approach: defined edge only. A 1 px `--border` or `--input` line, and no `box-shadow` anywhere (all `--shadow-*` theme steps are reset, and sonner's toast shadow is removed). Dialogs and sheets separate from the page by a border plus a backdrop of `--foreground` at 40%.

## Layout and composition

- Shell: a 240 px sidebar on sunken from `md` up; a full-width fixed bottom tab bar on phones. Content is `max-w-5xl`, padded 16 px (32 px from `md`). These geometries are fixed: the E2E checks them.
- Grid: the calendar is the grid. The month view is a ruled sheet: hairline `--border` rules between cells, no per-cell boxes, date numerals top-left in Fraunces with `tabular-nums`, today as an ink disc (`aria-current="date"`), out-of-month days on sunken. The week time grid has hour rules in `--border` and `text-xs` muted hour labels in `tabular-nums`.
- Spacing rhythm: tight within a group, loose between groups (see Spacing).
- Signature layout move: the masthead rule. Lists and sections sit on 1 px rules under a Fraunces heading; nothing is a floating card.
- Density: balanced. Scanning: F (title, then the day, then each row's time and title).
- Responsive: mobile first. Breakpoints `sm` (dialogs become centered, `max-w-lg`) and `md` (sidebar, larger masthead).

## Components and states

Hover is applied only through Tailwind's `hover:` variant (`@media (hover: hover)` in v4) and never on a disabled control. Focus is one treatment everywhere: a 2 px `--ring` outline with a 2 px offset (`focus-ring`), or inset for items that fill their container (`focus-ring-inset`); a base `:focus-visible` rule gives the same ring to every focusable element, native radios and checkboxes included.

| Component | Default | Hover | Focus | Disabled | Loading | Error | Selected |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Button primary | ink fill, paper text, `rounded-control`, `min-h-11` | `--primary-hover` | ring | 50% opacity, `cursor-not-allowed` | existing pending copy; `aria-busy` shows a progress cursor | none | none |
| Button outline | surface, 1 px `--input` border, ink text | hover tint | ring | 50% opacity | as primary | none | none |
| Button destructive | error fill, paper text | error at 90% | ring | 50% opacity | as primary | none | none |
| Text input, textarea, native select | surface, 1 px `--input` border, `rounded-control`, `min-h-11` | none | ring | sunken, 60% opacity | none | `aria-invalid`: error border, plus FieldError text with a lucide `CircleAlert` icon | none |
| Radio, checkbox | native, `accent-color: var(--primary)`, `size-5` | none | ring on the input | native | none | none | choice rows: a 2 px rule turns from `--border` to ink and the row fills sunken (`choice.ts`) |
| Nav, sidebar | muted-fg text | hover tint, ink text | inset ring | none | none | none | surface fill, ink text, semibold, a 2 px ink rule on the left edge, `aria-current` |
| Nav, tab bar | muted-fg text | none | inset ring | none | none | none | ink text, semibold, a 2 px ink rule on the top edge, `aria-current` |
| View and scope switchers (`segmented.ts`) | outline segments | hover tint | ring | none | none | none | ink-filled segment |
| Member chips, color swatches | member color, readable text | none | ring | none | none | none | a check icon on the swatch or chip, not color alone |
| Toasts (sonner) | surface, 1 px border, `rounded-panel`, no shadow | none | ring on the close button | none | none | error and success surfaces with their icon | none |
| Empty state | lucide icon `size-6` in muted-fg (no tile), Fraunces `text-lg` title, muted body | none | none | none | none | none | none |
| Scope choice (T21, `scope-choice.tsx`) | in `ResponsiveDialog` (bottom sheet below `sm`): native radios in choice rows, legend visually hidden (the dialog title names it), outline Cancel then primary Save or destructive Delete | choice rows: hover tint | ring on the radio and buttons | buttons 50% opacity while pending | pending copy on the confirm button | toast, and the form's inline alert for a save | choice rows: 2 px ink rule and sunken fill; "This event" first and selected when offered |
| Repeat field (T21, `repeat-fields.tsx`) | native select (`field-classes.ts`, `min-h-11`), label above; "Ends on" date input with a `text-sm` muted hint, shown only when repeating | none | ring | none | none | FieldError with `CircleAlert` | none |

- Inputs: label above the field (`text-sm` medium), validation on submit and in the server action, errors below the field with an icon.
- Overlays: one modal on native `<dialog>` (`ResponsiveDialog`): a bottom sheet below `sm`, a centered dialog from `sm` up. The browser traps and returns focus. Surface, 1 px border, `rounded-t-panel` / `rounded-panel`, a Fraunces `text-lg` title.
- Repeating and cancelled occurrences (T21): list rows and week blocks show a lucide `Repeat` (`size-4`, `aria-hidden`) after the title, in the row's text color (muted-fg in rows; the block's readable text color). Month chips and all-day bars draw no icon (a `text-xs` truncating chip has no room, and a smaller icon would be off-scale); every occurrence's accessible name ends with "repeats weekly" or "repeats monthly". A cancelled occurrence stays at its time: rows keep the `size-4` member dot and show "Cancelled" (`text-sm`, semibold, muted-fg) before a struck, muted title; chips and blocks drop the member fill for sunken with a 1 px dashed `--border` edge, muted-fg text, a `size-2` member-color dot (a shape, not a side tab), then "Cancelled" and the struck title. The details view says "Cancelled" above a struck title and offers no Edit. Meaning never rests on color: the word and the strike carry it.
- Event rows (`event-row.tsx`): the member color dot, the title, then the time. Title and time share one wrapping line: side by side when both fit, the time drops under the title when not (overnight spans on phones). The title is never squeezed to fit the time.
- Empty, loading, error: the empty state above; loading keeps the existing pending copy on the button; errors are text with an icon in `--destructive`, or an error toast.
- Shared class strings: `src/components/ui/field-classes.ts` (text fields), `src/components/ui/choice.ts` (radios, checkboxes, choice rows), `src/components/ui/segmented.ts` (view and scope switchers), `src/components/layout/masthead.ts` (the signature rule), `src/components/layout/section.ts` (ruled section headings, ruled lists, panels).

## Motion

- Duration scale: `--duration-fast: 150ms` (dialogs, hovers), `--duration-normal: 200ms`.
- Easing: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-exit: cubic-bezier(0.4, 0, 1, 1)`.
- What animates: `opacity`, `background-color` and `color` only. Dialogs and their backdrop fade in with `@starting-style`. No slide or scale: the E2E measures dialog boxes, and a moving box would make them flaky.
- Reduced motion: under `prefers-reduced-motion: reduce`, transitions are off and animations end at once.
- Signature motion: none.

## Iconography

- Set: lucide (`lucide-react`), the project's only icon set. Stroke: `--icon-stroke: 1.75` through a global `svg.lucide` rule. Sizes: `size-4` inline, `size-5` nav and toolbar, `size-6` empty states and the brand mark. Icons are `aria-hidden` next to a text label.

## Imagery and illustration

- Mode: none added. Child and adult photos stay as uploaded, cropped to a circle.
- Avoid: stock illustration, gradients, decorative blobs.
- Text over image: none.

## Dark mode

- Out of scope (Phase 1). `globals.css` holds light tokens only; the `.dark` block and dark variant were removed.

## Accessibility

- Contrast: AA verified by `src/lib/design/contrast.test.ts` against `globals.css` (text 4.5:1, control borders and the focus ring 3:1, text on every member color 4.5:1).
- Focus: visible 2 px ink ring on every focusable element (`e2e/design.spec.ts` checks nav links and the primary button).
- Keyboard: fully operable; native controls and `<dialog>`.
- Targets: 44 px for controls (`min-h-11`), 24 px minimum for every target (the phone tab bar is checked).
- Color independence: selected states use weight, a rule or a check icon; errors use an icon and text; member colors always sit next to a name.
- Reduced motion: respected. No sideways scroll at 390 px (checked on every screen).
- Axe: `e2e/a11y.spec.ts` runs axe (WCAG 2.2 A and AA rules, zero violations allowed, no rule disabled) at 1280×800 and 390×844 on every screen and dialog: auth, invite, onboarding, reset password, month, week and agenda, the event form, details, edit and delete confirm, Home, Family (and its forms and confirms) and Settings.
- Label in name (WCAG 2.5.3): a control's accessible name contains the text it shows. Event rows are named by title and shown time; week headers start with the weekday and number. A space between flex items keeps the visible texts apart for axe.
- Page title (WCAG 2.4.2): every page keeps `<title>`. `next.config.ts` sets `htmlLimitedBots: /.*/` (blocking metadata), because with streaming metadata a server action that sets a cookie removed the title after the reset-password request. `e2e/a11y.spec.ts` pins it.

## Tokens (source of truth)

```css
@theme inline {
  --font-sans: var(--font-atkinson), ui-sans-serif, system-ui, sans-serif;
  --font-display: var(--font-fraunces), ui-serif, Georgia, serif;
  --font-heading: var(--font-display);
  /* --color-<role>: var(--<role>) for every role below */
}
@theme {
  --text-xs: 0.75rem;   --text-sm: 0.875rem;  --text-base: 1rem;  --text-lg: 1.25rem;
  --text-xl: 1.5625rem; --text-2xl: 1.953125rem; --text-3xl: 2.44140625rem; /* 4xl+ initial */
  --radius-*: initial; --radius-control: 0.375rem; --radius-panel: 0.875rem;
  --shadow-*: initial; --inset-shadow-*: initial; --drop-shadow-*: initial; --text-shadow-*: initial;
}
:root {
  --background: oklch(0.985 0.004 85); --surface: oklch(1 0 0); --sunken: oklch(0.955 0.006 85);
  --foreground: oklch(0.23 0.02 55); --muted-foreground: oklch(0.48 0.015 55);
  --border: oklch(0.885 0.008 85); --input: oklch(0.56 0.012 55);
  --primary: oklch(0.25 0.02 55); --primary-hover: oklch(0.34 0.02 55);
  --primary-foreground: oklch(0.985 0.004 85); --ring: var(--foreground);
  --accent: oklch(0.935 0.008 85);
  --success: oklch(0.47 0.11 150); --success-surface: oklch(0.955 0.035 150);
  --warning: oklch(0.52 0.11 65); --warning-surface: oklch(0.96 0.045 85);
  --destructive: oklch(0.51 0.19 27); --destructive-surface: oklch(0.955 0.025 25);
  --focus-ring-width: 0.125rem; --focus-ring-offset: 0.125rem;
  --duration-fast: 150ms; --duration-normal: 200ms;
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1); --ease-exit: cubic-bezier(0.4, 0, 1, 1);
  --icon-stroke: 1.75;
}
```

- Adapter: shadcn semantic tokens in `:root`, projected through Tailwind v4 `@theme inline`; scale tokens in `@theme`. See `src/app/globals.css` for the full list, including the shadcn aliases (`--card`, `--muted`, `--sidebar-*`, ...).
- Guard: `src/lib/design/style-guard.test.ts` fails on raw hex or color functions, Tailwind palette classes, arbitrary px or color values, shadows, default radii and text above `3xl` in the restyled folders.

## Cards and surfaces

- No floating cards. Content sits on the paper under ruled headings; groups are separated by 1 px `--border` rules. Surfaces (white) are for things that sit above the page: dialogs, sheets, inputs, toasts. A panel (the invite link) is sunken with a border. Never a card inside a card.

## Slop audit

- Date: 2026-12-04 | Result: pass after fixing 3 tells.
- How: before and after screenshots of Login, Onboarding, Calendar (month), the new-event dialog, Home, Family and Settings at 1280x800 and 390x844 (`DESIGN_SCREENSHOTS=1 npx playwright test e2e/design-screenshots.spec.ts`, written to the gitignored `test-results/`). A reviewer compared them against this file and `references/slop-checklist.md`.
- Fixed:
  - Dialog shots were taken mid-fade, so the spec now emulates reduced motion.
  - The native file input (photo) looked unstyled. Its button is now a small outline control on sunken, and the text is centered.
  - On phones the calendar toolbar wrapped under the period title. The title is `text-lg` below `sm`, so title and controls share one row.
- Accepted, with reasons:
  - Settings has one primary Save per section: each section is its own form with its own save.
  - The two segmented controls on the calendar: view and scope are separate decisions (CAL-4, D-16).
  - Atkinson's slashed zero: it is part of the hyperlegible design.
  - "Family Calendar" wraps to two centered lines inside the scope switcher at 390 px. The copy is fixed (PRD), and control text stays at 14 px. Segments are tighter below `sm` (`px-2`, `leading-tight`).
  - The calendar keeps two masthead rules (the page title, then the period title). The period title is the calendar's masthead by design.
- Accessibility gate: contrast is checked by test. A 2 px focus ring is checked on nav links, the primary button, a radio and a swatch. Phone tab targets are 24 px or more. Nothing scrolls sideways on any screen. Selection shows as weight, a rule or a check. Reduced motion is respected.
- T21 addendum (2026-12-06, #76): the repeat marker, the cancelled occurrence (rows, chips, blocks, details) and the scope choice add no token, color, font, radius, icon size or package. Checked: no meaning by color alone (the word "Cancelled" and the strike), no side-tab borders (the cancelled chip's member cue is a dot), targets stay 24 px or more (`min-h-6` chips, `min-h-11` rows and choice rows), muted-fg on sunken is 5.7:1, no motion added. Axe runs on the form with Repeat set, both scope choices and a cancelled occurrence in agenda, month and week (`e2e/a11y.spec.ts`).
- Bare-structure check: the chrome is achromatic; without the member colors, the app reads as ink rules and serif titles on paper, not stock shadcn.

## Changelog

- 2026-12-04: First version (#54, D-17). Wall Planner direction, OKLCH tokens, Fraunces + Atkinson Hyperlegible Next, the masthead, the component state matrix, the contrast test and the style guard. Deviation from the plan: the sidebar sits on sunken, so its selected item is a surface fill with a 2 px ink rule on the left edge (a sunken fill would not show on a sunken sidebar).
- 2026-12-04: Every screen restyled (#54 parts 2 and 3): auth, onboarding, invite, Family, Settings, the calendar (month, week, agenda, the T15 scope switcher and member filter), the event dialogs, Home (T16) and the member chips. Destructive confirms (remove, revoke, delete, leave) use the destructive button. The slop audit was recorded. The style guard now covers every component folder.
- 2026-12-05: Event rows wrap the time under the title when both do not fit, so overnight titles stay readable on phones (#60).
- 2026-12-05: Axe suite added (#18, D-18). One finding, `label-content-name-mismatch`, fixed in the event rows and week headers; no token, color, label or icon changed.
- 2026-12-06: Recurring events (#76, T21; D-20, D-24, D-27). The Repeat field, the scope choice, the repeat marker and the cancelled occurrence style (see Components and states). No new tokens.
