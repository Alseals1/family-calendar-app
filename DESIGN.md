# DESIGN.md - Family Calendar

The design source of truth (CLAUDE.md, "Design work"). The PRD wins on product rules, copy and scope; this file wins on look and feel. Tokens live in `src/app/globals.css`.

**Status (2026-12-09): adopted, not yet built.** This file now describes the Swiss Transit direction (D-28), which replaces Wall Planner (D-17). Until the migration issue lands, `globals.css`, the style guard and the contrast tests still hold the Wall Planner tokens. Do not restyle a single screen on its own: the migration changes the tokens, the guard, the contrast pairs and every screen in one planned issue, so the app never mixes two looks.

## Context

- Source: D-28 in `docs/prd.md` section 11 (the owner, 2026-12-09). Direction designed with Gemini in a review loop with Claude; the owner chose it from three options.
- Artifact type: mobile-first scheduling app: Home, a dense calendar, forms and dialogs, settings lists.
- Audience: two parents, mostly on phones, often in a hurry. Children appear only as color-coded profiles.
- Primary action: see what the family is doing today, and add an event fast.
- Adjectives: calm, exact, trustworthy, private, quick.
- Visual word translations:
  - exact -> a monospaced time column with tabular numerals, hairline rules, a strict grid.
  - calm -> colorless chrome, one near-black accent, 150 to 200 ms fades, nothing bounces.
  - private -> a faint diagonal hatch and a lock on the viewer's private events.
  - quick -> 44 px targets, one obvious primary button, + Event always in thumb reach.
- Aesthetic essence: a timetable for the family.
- Single-minded proposition: you can read your family's day the way you read a train board.
- References: Swiss railway timetables and departure boards (the time column, the ruled rows), not their colors.
- Mode: light and dark (see "Dark mode"). Density: balanced; the calendar is dense, forms get more air.
- Constraints: Next.js App Router, Tailwind v4, shadcn semantic tokens, lucide icons, Google Fonts through `next/font/google` only, no new packages. WCAG 2.2 AA is a gate in both modes. Works at 390x844 and 1280x800. The 8 member colors and the unassigned gray (D-13, CAL-6) and the exact visibility labels (PRD section 4) are fixed.

## Aesthetic

- Direction: "Swiss Transit".
- Defining trait: time is the anchor and **color only ever means a person**. The app's own accent is achromatic, so it can never be mistaken for a member color.
- Signature moves:
  - **The time column.** Every event list (Today, Next 7 days, agenda) puts start time and duration in a fixed right-aligned mono column, so times line up down the screen.
  - **The privacy hatch.** The viewer's own private events sit on a faint diagonal hatch with a lock icon and the label "Private — Only you".
  - **The now line.** A thin accent rule with a time tag crosses today's list at the current time.
  - **The Family Pulse bar.** One column per person (see Components).

## Typography

- Sans: Plus Jakarta Sans (variable) | Google Fonts via `next/font/google` | SIL OFL. Weights 500, 600, 700, 800. Titles, event names, body, buttons, labels.
- Mono: JetBrains Mono (variable) | Google Fonts via `next/font/google` | SIL OFL. Weights 500 and 600. **Only for times, durations, dates, day tags, counts and the week tag**, always with `tabular-nums`. Not for headings or body copy.
- CSS variables: `--font-jakarta` and `--font-jetbrains` (set by next/font on `<html>`), projected as `--font-sans` and `--font-mono`.
- Scale (base 16 px, ratio about 1.2; Tailwind's steps are re-valued in `@theme`):

  | Class | Size | Line height | Use |
  | --- | --- | --- | --- |
  | `text-xs` | 12 px | 1.35 | the minimum on phones: mono times and tags, badges, tab labels, the "You" marker |
  | `text-sm` | 14 px | 1.45 | labels, buttons, meta, the visibility line |
  | `text-base` | 16 px | 1.5 | body, event titles |
  | `text-lg` | 18 px | 1.35 | section and dialog titles, empty-state titles |
  | `text-xl` | 20 px | 1.2 | the date header on phones |
  | `text-2xl` | 24 px | 1.15 | page titles on desktop |
  | `text-3xl` | 30 px | 1.1 | the date header on desktop only |

  `text-4xl` and larger stay banned by the style guard. Nothing is smaller than 12 px.
- Tracking: titles -0.02em, mono +0.02em. Uppercase only in mono section labels ("TODAY · 5 EVENTS") and day tags; never uppercase body text or buttons.

## Color

- Strategy: the 8 member hues cover most of the wheel, so the chrome is colorless slate and the only accent is near-black (light mode) or near-white (dark mode). The only chromatic hues on screen are member colors (data) and the message colors (always with an icon and text).
- Distribution: about 70% page and surface, 25% ink text and rules, 5% or less accent fills.
- Contrast ratios are WCAG 2.x, computed for this file; the migration issue adds them to `src/lib/design/contrast-pairs.ts`.

### Light

| Role | Token | OKLCH | Hex | Checks |
| --- | --- | --- | --- | --- |
| page | `--background`, `--sunken`, `--muted`, `--sidebar` | oklch(0.984 0.003 248) | #f8fafc | |
| surface | `--surface`, `--card`, `--popover` | oklch(1 0 0) | #ffffff | event cards, dialogs, header, tab bar |
| hover tint | `--accent` | oklch(0.968 0.007 248) | #f1f5f9 | |
| ink | `--foreground`, `--ring` | oklch(0.208 0.040 266) | #0f172a | 17.1:1 page, 17.9:1 surface |
| secondary ink | `--secondary-foreground` | oklch(0.372 0.039 257) | #334155 | 9.9:1 page |
| muted ink | `--muted-foreground` | oklch(0.446 0.037 257) | #475569 | 7.2:1 page, 6.9:1 hover, 7.0:1 on the hatch |
| rule | `--border` | oklch(0.929 0.013 256) | #e2e8f0 | decorative |
| control border | `--input` | oklch(0.554 0.041 257) | #64748b | 4.6:1 page, 4.8:1 surface (needs 3:1) |
| accent | `--primary` | oklch(0.208 0.040 266) | #0f172a | + Event, active tab, now line, selected states |
| accent hover | `--primary-hover` | oklch(0.279 0.037 260) | #1e293b | |
| on accent | `--primary-foreground` | oklch(1 0 0) | #ffffff | 17.9:1 on accent, 14.6:1 on hover |
| hatch stripe | `--hatch` | oklch(0.972 0.005 258) | #f4f6f9 | stripes 5 px surface / 4 px hatch at -45 deg |
| success | `--success` | oklch(0.469 0.109 150) | #206b38 | 6.2:1 page |
| warning | `--warning` | oklch(0.520 0.110 66) | #935a11 | 5.4:1 page |
| error | `--destructive` | oklch(0.509 0.190 27) | #ba1e20 | 6.1:1 page; white text on it 6.4:1 |

### Dark

| Role | OKLCH | Hex | Checks |
| --- | --- | --- | --- |
| page | oklch(0.180 0.032 267) | #0b1120 | |
| surface | oklch(0.235 0.034 262) | #151e2e | |
| hover tint | oklch(0.279 0.037 260) | #1e293b | |
| ink | oklch(0.968 0.007 248) | #f1f5f9 | 17.2:1 page, 15.3:1 surface |
| secondary ink | oklch(0.869 0.020 253) | #cbd5e1 | 12.7:1 page |
| muted ink | oklch(0.711 0.035 257) | #94a3b8 | 7.3:1 page, 5.7:1 hover, 6.0:1 on the hatch |
| rule | oklch(0.330 0.036 258) | #2a3648 | decorative |
| control border | oklch(0.629 0.038 258) | #7b8aa0 | 5.4:1 page, 4.8:1 surface |
| accent | oklch(0.968 0.007 248) | #f1f5f9 | the accent inverts to near-white |
| accent hover | oklch(0.869 0.020 253) | #cbd5e1 | |
| on accent | oklch(0.180 0.032 267) | #0b1120 | 17.2:1 on accent, 12.7:1 on hover |
| hatch stripe | oklch(0.263 0.035 261) | #1b2536 | |
| success | oklch(0.800 0.182 152) | #4ade80 | 10.8:1 page |
| warning | oklch(0.837 0.164 84) | #fbbf24 | 11.3:1 page |
| error | oklch(0.711 0.166 22) | #f87171 | 6.8:1 page; page-colored text on it 6.8:1 |

- Member colors in dark mode: unchanged (D-13). As marks (bars, dots, caps) each is 3.1:1 or more on the dark surface and page, which meets the 3:1 rule for non-text marks. Text on a member color still uses `readableTextColor`. A member color is never used as text color in either mode.

## Spacing, radius, shadow

- Spacing base: 4 px (Tailwind default). Rhythm: 8 px between event rows, 12 px inside a card, 16 px screen padding on phones (32 px from `md`), 24 px between sections.
- Radius (2 values plus round): `--radius-control: 0.5rem` (cards, inputs, buttons, tags, badges) and `--radius-panel: 1.25rem` (bottom sheets and dialogs). Pills (the + Event button, segmented controls) and dots use `rounded-full`.
- Shadow: none, separation by 1 px rules and the member color bar. **One exception:** `--shadow-float` on the + Event button only, because it floats over scrolling content (light: a soft dark shadow; dark: none, plus a 1 px rule). The style guard allows that one token.

## Layout and composition

- Shell, phone: header (56 px) and Family Pulse bar on surface, then the scrolling list on the page color, then a fixed bottom tab bar (64 px). + Event is a pill 16 px from the right, 14 px above the tab bar; the list has bottom padding so nothing hides under it.
- Shell, desktop (from `md`): a 220 px sidebar on surface with the + Event button at the top (full width, 44 px) and the nav below. The header and the Pulse bar run across the top of the content. Content `max-w-6xl`.
- Home, phone, top to bottom: date header ("WED, DEC 9" in sans 800 plus a mono week tag "W50"; a "Show all" button appears only while a person is selected) -> Family Pulse bar -> "TODAY · N EVENTS" with past events, the now line, then upcoming -> "NEXT 7 DAYS" grouped under mono day tags ("THU, DEC 10") with a hairline -> calm empty state when today is done.
- Home, desktop: Today on the left (about 55%), Next 7 days on the right (about 45%), each with the same time column.
- Event row: a grid of a 72 px time column (start time over duration, right-aligned mono) and a card: 4 px left bar in the member color, the title (base, 700) with a name badge (dot + name) on the right, then the visibility line (lucide icon + the exact label, `text-sm`, muted). The title is never squeezed by the badge: the badge wraps under the title when space runs out.
- Calendar month and week views: the grid is ruled with hairlines like a timetable; date numerals and hour labels are mono with `tabular-nums`; today is an accent disc (`aria-current="date"`). Event chips use the member color with readable text and keep the name or initial in the accessible name.

## Components and states

Hover only through Tailwind's `hover:` variant, never on a disabled control. One focus treatment: a 2 px `--ring` outline with a 2 px offset (inset for items that fill their container).

| Component | Default | Hover | Focus | Disabled | Selected |
| --- | --- | --- | --- | --- | --- |
| Button primary | accent fill, on-accent text, `rounded-control`, `min-h-11` | accent hover | ring | 50% opacity | none |
| + Event | primary, `rounded-full`, `min-h-12`, plus icon, the one `--shadow-float` | accent hover | ring | 50% opacity | none |
| Button outline | surface, 1 px control border, ink text | hover tint | ring | 50% opacity | none |
| Input, select, textarea | surface, 1 px control border, `min-h-11` | none | ring | page fill, 60% opacity | error: error border plus icon and text |
| Family Pulse column | surface, 4 px member color cap, name (`text-xs` 700), today's count (mono) | hover tint | inset ring | none | hover tint fill, 6 px cap, a check icon instead of the dot, 2 px accent rule at the bottom, `aria-pressed` |
| Event card | surface, 1 px rule, 4 px member bar | hover tint | ring | none | while a person is selected: their cards get a 6 px bar; the others turn muted ink on the page color (never lowered opacity) |
| Private event card (viewer's own) | the hatch behind the card, lock icon | as card | as card | none | as card |
| Nav, sidebar | muted ink | hover tint, ink | inset ring | none | ink, 700, a 2 px accent rule on the left, `aria-current` |
| Nav, tab bar | muted ink, icon over label | none | inset ring | none | ink, 800, a 3 px accent rule on top, `aria-current` |
| Segmented controls | outline segments | hover tint | ring | none | accent-filled segment |
| Member chips, swatches | member color, readable text | none | ring | none | a check icon, not color alone |
| Empty state | lucide icon `size-5` muted, `text-base` 600 text, mono tag on the right | none | none | none | none |
| Scope choice (T21, `scope-choice.tsx`) | in `ResponsiveDialog`: native radios in choice rows, legend visually hidden (the dialog title names it), outline Cancel then primary Save or destructive Delete | choice rows: hover tint | ring on the radio and buttons | buttons 50% opacity while pending | choice rows: a 2 px accent rule and hover-tint fill; "This event" first and selected when offered |
| Repeat field (T21, `repeat-fields.tsx`) | native select, `min-h-11`, label above; "Ends on" date input with a `text-sm` muted hint, shown only when repeating | none | ring | none | error: FieldError with `CircleAlert` |

- Pulse bar rules: one column per member plus "Family" (gray). The viewer's own column shows "You" under the name. With more than 5 columns on a phone the bar scrolls sideways inside itself; the page never does.
- **Privacy rule (PRD section 4 wins over any mockup):** another adult's private events never appear in any form: no row, no hatch, no busy block, no count in the Pulse bar.
- Overlays: one modal on native `<dialog>` (`ResponsiveDialog`): a bottom sheet below `sm`, a centered dialog from `sm` up. Surface, 1 px rule, `rounded-panel`, backdrop of the ink at 45%.
- Toasts: surface, 1 px rule, `rounded-control`, no shadow.
- Repeating and cancelled occurrences (T21, D-20, D-24, D-27): list rows and week blocks show a lucide `Repeat` (`size-4`, `aria-hidden`) after the title, in the row's text color. Month chips and all-day bars draw no icon; every occurrence's accessible name ends with "repeats weekly" or "repeats monthly". A cancelled occurrence stays at its time: rows keep the member bar and show "Cancelled" (`text-sm`, 600, muted ink) before a struck, muted title; chips and blocks drop the member fill for the page color with a 1 px dashed rule, muted text, a small member-color dot, then "Cancelled" and the struck title. The details view says "Cancelled" above a struck title and offers no Edit. Meaning never rests on color: the word and the strike carry it. These keep working unchanged through the T25 migration.

## Motion

- Durations: `--duration-fast: 150ms`, `--duration-normal: 200ms`. Easing: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-exit: cubic-bezier(0.4, 0, 1, 1)`.
- What animates: `opacity`, `background-color`, `color` and the card bar width. No slide, scale or lift (the + Event button does not move on hover). Dialogs fade in with `@starting-style`.
- The now line updates once a minute without animation.
- Reduced motion: transitions are off.

## Iconography

- lucide (`lucide-react`) only. Stroke `--icon-stroke: 2`. Sizes: `size-4` inline and in the visibility line, `size-5` nav and toolbar. Icons next to text are `aria-hidden`.
- Visibility icons: Private `Lock`, Shared `Users`, Family `House`.

## Imagery and illustration

- None added. Photos stay as uploaded, cropped to a circle. No gradients, blobs or stock illustration. The hatch is the only pattern.

## Dark mode

- In scope (D-28). The theme follows the device (`prefers-color-scheme`). A manual switch in Settings is not decided yet (it would be a new product decision).
- Tokens: the light values in `:root`, the dark values under `@media (prefers-color-scheme: dark)` (or a `.dark` class if a manual switch is added later). Components never branch on the mode: they use the same tokens.
- Every contrast pair in the Color section is checked in both modes by the contrast test.
- Screenshots and the axe suite run in both modes (Playwright `colorScheme`).

## Accessibility

- Contrast: AA in both modes, verified by `src/lib/design/contrast.test.ts` against `globals.css` (text 4.5:1, control borders, member marks and the focus ring 3:1, text on every member color 4.5:1).
- Focus: a visible 2 px ring on every focusable element.
- Targets: 44 px for controls (`min-h-11`), 24 px minimum for every target; Pulse columns are 64 px tall.
- Color independence: member color always sits next to a name or initial; selection uses a check, weight or a rule; private uses the hatch plus a lock plus the label; errors use an icon and text.
- Reduced motion respected. No sideways page scroll at 390 px.
- Axe: `e2e/a11y.spec.ts` (WCAG 2.2 A and AA, zero violations) at 1280x800 and 390x844, in light and dark.
- Label in name (WCAG 2.5.3) and page titles (2.4.2) as before: event rows are named by title and shown time; every page keeps `<title>`.

## Tokens (target for the migration issue)

```css
@theme inline {
  --font-sans: var(--font-jakarta), ui-sans-serif, system-ui, sans-serif;
  --font-mono: var(--font-jetbrains), ui-monospace, monospace;
  /* --color-<role>: var(--<role>) for every role below */
}
@theme {
  --text-xs: 0.75rem; --text-sm: 0.875rem; --text-base: 1rem; --text-lg: 1.125rem;
  --text-xl: 1.25rem; --text-2xl: 1.5rem; --text-3xl: 1.875rem; /* 4xl+ initial */
  --radius-*: initial; --radius-control: 0.5rem; --radius-panel: 1.25rem;
  --shadow-*: initial; --shadow-float: 0 8px 20px -4px oklch(0.208 0.040 266 / 0.3);
}
:root {
  --background: oklch(0.984 0.003 248); --surface: oklch(1 0 0); --accent: oklch(0.968 0.007 248);
  --foreground: oklch(0.208 0.040 266); --secondary-foreground: oklch(0.372 0.039 257);
  --muted-foreground: oklch(0.446 0.037 257); --border: oklch(0.929 0.013 256); --input: oklch(0.554 0.041 257);
  --primary: oklch(0.208 0.040 266); --primary-hover: oklch(0.279 0.037 260); --primary-foreground: oklch(1 0 0);
  --ring: var(--foreground); --hatch: oklch(0.972 0.005 258);
  --success: oklch(0.469 0.109 150); --warning: oklch(0.520 0.110 66); --destructive: oklch(0.509 0.190 27);
  --focus-ring-width: 0.125rem; --focus-ring-offset: 0.125rem;
  --duration-fast: 150ms; --duration-normal: 200ms;
  --ease-out: cubic-bezier(0.23, 1, 0.32, 1); --ease-exit: cubic-bezier(0.4, 0, 1, 1);
  --icon-stroke: 2;
}
@media (prefers-color-scheme: dark) {
  :root {
    --background: oklch(0.180 0.032 267); --surface: oklch(0.235 0.034 262); --accent: oklch(0.279 0.037 260);
    --foreground: oklch(0.968 0.007 248); --secondary-foreground: oklch(0.869 0.020 253);
    --muted-foreground: oklch(0.711 0.035 257); --border: oklch(0.330 0.036 258); --input: oklch(0.629 0.038 258);
    --primary: oklch(0.968 0.007 248); --primary-hover: oklch(0.869 0.020 253); --primary-foreground: oklch(0.180 0.032 267);
    --hatch: oklch(0.263 0.035 261);
    --success: oklch(0.800 0.182 152); --warning: oklch(0.837 0.164 84); --destructive: oklch(0.711 0.166 22);
    --shadow-float: none;
  }
}
```

- The success, warning and error surfaces (message backgrounds) are set in the migration issue and checked by the contrast test in both modes.
- Guard: `src/lib/design/style-guard.test.ts` keeps failing on raw hex or color functions in components, palette classes, arbitrary values, default radii and text above `3xl`; the migration allows only `shadow-float`.

## Slop audit

- Not run yet for Swiss Transit. The migration issue runs it in both modes with the screenshot spec (`DESIGN_SCREENSHOTS=1`) and records the result here.
- Known risks to check: uppercase mono spreading beyond times and dates; cards turning into generic shadowed shadcn cards; the slate accent drifting toward the member blue.

## Changelog

- 2026-12-09: Rewritten for the Swiss Transit direction (D-28, the owner), replacing Wall Planner (D-17). Designed with Gemini and reviewed by Claude: timetable time column, Family Pulse bar, privacy hatch, now line, Plus Jakarta Sans and JetBrains Mono, achromatic slate with a near-black accent, light and dark mode. Review fixes recorded: no card shadows, 12 px minimum, mono only for times and dates, a "You" marker, and the privacy rule. Not built yet: see Status.
- 2026-12-04: First version (#54, D-17). Wall Planner direction, OKLCH tokens, Fraunces + Atkinson Hyperlegible Next, the masthead, the component state matrix, the contrast test and the style guard. Deviation from the plan: the sidebar sits on sunken, so its selected item is a surface fill with a 2 px ink rule on the left edge (a sunken fill would not show on a sunken sidebar).
- 2026-12-04: Every screen restyled (#54 parts 2 and 3): auth, onboarding, invite, Family, Settings, the calendar (month, week, agenda, the T15 scope switcher and member filter), the event dialogs, Home (T16) and the member chips. Destructive confirms (remove, revoke, delete, leave) use the destructive button. The slop audit was recorded. The style guard now covers every component folder.
- 2026-12-05: Event rows wrap the time under the title when both do not fit, so overnight titles stay readable on phones (#60).
- 2026-12-05: Axe suite added (#18, D-18). One finding, `label-content-name-mismatch`, fixed in the event rows and week headers; no token, color, label or icon changed.
- 2026-12-06: Recurring events (#76, T21; D-20, D-24, D-27). The Repeat field, the scope choice, the repeat marker and the cancelled occurrence style (see Components and states). No new tokens.
