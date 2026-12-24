# DESIGN.md - Family Calendar

The design source of truth (CLAUDE.md, "Design work"). The PRD wins on product rules, copy and scope; this file wins on look and feel. Tokens live in `src/app/globals.css`.

**Status (2026-12-09): specified (D-30), partly built.** The tokens, Michroma page titles, member-filled event rows and the Home date are on `dev`; the calendar, dialogs and the screenshot audit are still to build. The look changes from Swiss Transit (D-28, built in #92 and #97 to #100) to Night Calendar (D-30): a dark-first calendar with a steel-blue accent, a wide display face for dates and page titles, and member-colour event fills. The change is built in this repo, in the order in `docs/tasks.md`. Until the rest lands, some screens still show the Swiss Transit layout.

## Context

- Source: D-30 in `docs/prd.md` section 11 (the owner, 2026-12-09). It replaces the look in D-28. The reference is the "Dark Mode UI Design for Mobile Calendar App" shot by Joe Folino on Dribbble. The owner asked for the app to look similar to it, and to keep what works from the current design.
- Artifact type: mobile-first scheduling app: Home, a dense calendar, forms and dialogs, settings lists.
- Audience: two parents, mostly on phones, often in a hurry. Children appear only as color-coded profiles.
- Primary action: see what the family is doing today, and add an event fast.
- Adjectives: calm, clear, trustworthy, private, quick.
- Visual word translations:
  - clear -> dark slate page, one steel-blue accent, large date numerals, generous rhythm.
  - calm -> colorless chrome, 150 to 200 ms fades, nothing bounces.
  - private -> a faint diagonal hatch and a lock on the viewer's private events.
  - quick -> 44 px targets, one obvious primary button, + Event always in thumb reach.
- Aesthetic essence: the family's day as a set of large, dated panels.
- Constraints: Next.js App Router, Tailwind v4, shadcn semantic tokens, lucide icons, Google Fonts through `next/font/google` only, no new packages. WCAG 2.2 AA is a gate in both modes. Works at 390x844 and 1280x800. The 8 member colors and the unassigned gray (D-13, CAL-6) and the exact visibility labels (PRD section 4) are fixed.

## Aesthetic

- Direction: "Night Calendar".
- Defining trait: the page is near-black slate, the date is the largest thing on screen, and **event fills use the member colors**. The app's own accent is a steel blue that is never a member color.
- Signature moves:
  - **The wide date.** The date header and page titles use Michroma, a wide geometric display face, at a size that makes the day the first thing you read.
  - **Member fills.** An event card is filled with its member color (readable text on top), so a person's events are recognisable at a glance. The 4 px left bar from D-28 stays as the marker on rows without a fill.
  - **The privacy hatch.** The viewer's own private events sit on a faint diagonal hatch with a lock icon and the label "Private — Only you".
  - **The now line.** A thin accent rule with a time tag crosses today's list at the current time.
  - **The Family Pulse bar.** One column per person (see Components).

## Typography

- Display: Michroma (regular) | Google Fonts via `next/font/google` | SIL OFL. Used **only** for the date header on Home, page titles and section headings on desktop. Never for body text, buttons, labels or event titles. Exposed as the `font-display` utility.
- Sans: Plus Jakarta Sans (variable) | Google Fonts via `next/font/google` | SIL OFL. Weights 500, 600, 700, 800. Event names, body, buttons, labels.
- Mono: JetBrains Mono (variable) | Google Fonts via `next/font/google` | SIL OFL. Weights 500 and 600. **Only for times, durations, dates in lists, day tags, counts and the week tag**, always with `tabular-nums`. Not for headings or body copy.
- CSS variables: `--font-michroma`, `--font-jakarta` and `--font-jetbrains` (set by next/font on `<html>`), projected as `--font-display`, `--font-sans` and `--font-mono`.
- Scale (base 16 px, ratio about 1.2; Tailwind's steps are re-valued in `@theme`):

  | Class | Size | Line height | Use |
  | --- | --- | --- | --- |
  | `text-xs` | 12 px | 1.35 | the minimum on phones: mono times and tags, badges, tab labels, the "You" marker |
  | `text-sm` | 14 px | 1.45 | labels, buttons, meta, the visibility line |
  | `text-base` | 16 px | 1.5 | body, event titles |
  | `text-lg` | 18 px | 1.35 | section and dialog titles, empty-state titles |
  | `text-xl` | 20 px | 1.2 | page titles on phones (Michroma) |
  | `text-2xl` | 24 px | 1.15 | page titles on desktop (Michroma) |
  | `text-3xl` | 30 px | 1.1 | the date header on phones and desktop (Michroma) |

  `text-4xl` and larger stay banned by the style guard. Nothing is smaller than 12 px.
- Tracking: Michroma 0 (the face is already wide); Plus Jakarta titles -0.02em; mono +0.02em. Uppercase only in mono section labels ("TODAY · 5 EVENTS") and day tags; never uppercase body text or buttons.

## Color

- Strategy: the chrome is near-black slate in dark mode and white-grey in light mode. The one accent is a steel blue. Member colors (D-13) are the only other hues on screen, and they are data: they fill event cards and mark people. Message colors always come with an icon and text.
- Distribution: about 70% page and surface, 25% ink text and rules, 5% or less accent and member fills.
- Contrast ratios are WCAG 2.x, computed for this file with the WCAG formula; the migration issue adds them to `src/lib/design/contrast-pairs.ts`.

### Dark (default)

| Role | Token | Hex | Checks |
| --- | --- | --- | --- |
| page | `--background`, `--sunken`, `--muted`, `--secondary` | #08080b | |
| surface | `--surface`, `--card`, `--popover`, `--sidebar` | #16171f | event rows, dialogs, header, sidebar, tab bar |
| hover tint | `--accent`, `--sidebar-accent` | #1e2233 | |
| ink | `--foreground`, `--ring` | #f3f4f7 | 18.2:1 page, 16.2:1 surface |
| secondary ink | `--secondary-foreground` | #c9ccd6 | 11.1:1 surface |
| muted ink | `--muted-foreground` | #a9acb8 | 8.8:1 page, 7.9:1 surface, 7.0:1 hover, 7.4:1 on the hatch |
| rule | `--border` | #2a2c38 | decorative |
| control border | `--input` | #6e7384 | 4.2:1 page, 3.8:1 surface (needs 3:1) |
| accent | `--primary` | #6a9bd6 | 6.9:1 on page; the + Event pill, active tab, now line, selected states |
| accent hover | `--primary-hover` | #7aa6dc | |
| on accent | `--primary-foreground` | #08080b | 6.9:1 on accent, 7.9:1 on hover |
| hatch stripe | `--hatch` | #1b1d28 | stripes 5 px surface / 4 px hatch at -45 deg |
| success | `--success` | #4ade80 | 11.5:1 page |
| warning | `--warning` | #fbbf24 | 12.0:1 page |
| error | `--destructive` | #f87171 | 7.2:1 page; page-colored text on it 7.2:1 |

### Light

| Role | Token | Hex | Checks |
| --- | --- | --- | --- |
| page | `--background`, `--sunken`, `--muted`, `--secondary` | #f4f5f8 | |
| surface | `--surface`, `--card`, `--popover`, `--sidebar` | #ffffff | |
| hover tint | `--accent`, `--sidebar-accent` | #e8ebf2 | |
| ink | `--foreground`, `--ring` | #08080b | 18.4:1 page, 20.0:1 surface |
| secondary ink | `--secondary-foreground` | #3a3d4a | 10.8:1 surface |
| muted ink | `--muted-foreground` | #5a5e6b | 5.9:1 page, 6.5:1 surface, 5.4:1 hover, 5.7:1 on the hatch |
| rule | `--border` | #dadde6 | decorative |
| control border | `--input` | #7a7f8e | 3.7:1 page, 4.0:1 surface |
| accent | `--primary` | #2b5789 | 6.8:1 on page; + Event, active tab, now line, selected states |
| accent hover | `--primary-hover` | #234873 | |
| on accent | `--primary-foreground` | #ffffff | 7.4:1 on accent, 9.4:1 on hover |
| hatch stripe | `--hatch` | #eef0f5 | |
| success | `--success` | #1e6b3a | 6.0:1 page |
| warning | `--warning` | #8a5a0b | 5.4:1 page |
| error | `--destructive` | #b42318 | 6.0:1 page; white text on it 6.4:1 |

- Member colors: unchanged (D-13). Each member color fills an event card in dark mode with `readableTextColor` on top, and marks a person as a bar, dot or cap. As marks, each is 3:1 or more against the dark surface, which the contrast test asserts. A member color is never used as text color.
- Fills use the member color at full strength, not a tint, so the card stays a clear member mark. The pastel bands of the reference are not used for events; they are not a member color.

## Spacing, radius, shadow

- Spacing base: 4 px (Tailwind default). Rhythm: 8 px between event rows, 12 px inside a card, 16 px screen padding on phones (32 px from `md`), 24 px between sections.
- Radius (2 values plus round): `--radius-control: 0.75rem` (cards, inputs, buttons, tags, badges) and `--radius-panel: 1.5rem` (bottom sheets and dialogs). Pills (the + Event button, segmented controls) and dots use `rounded-full`. The reference is rounder than D-28; this matches it.
- Shadow: none, separation by 1 px rules, the member fill and the member bar. **One exception:** the `shadow-float` utility on the + Event button only, because it floats over scrolling content (light: a soft dark shadow; dark: none, the steel-blue fill carries it). It reads `--float-shadow` from `:root`. The style guard allows that one class.

## Layout and composition

- Shell, phone: header (56 px) on surface, then the scrolling list on the page color, then a fixed bottom tab bar (64 px). + Event is a pill 16 px from the right, 14 px above the tab bar; the list has bottom padding so nothing hides under it.
- Shell, desktop (from `md`): a 220 px sidebar on surface with the + Event button at the top (full width, 44 px) and the nav below. Content `max-w-6xl`.
- Home, phone, top to bottom: date header (the day in Michroma, the weekday and month in sans 700, a mono week tag "W50"; a "Show all" button appears only while a person is selected) -> Family Pulse bar -> "TODAY · N EVENTS" with past events, the now line, then upcoming -> "NEXT 7 DAYS" grouped under mono day tags ("THU, DEC 10") -> calm empty state when today is done.
- Home, desktop: Today on the left (about 55%), Next 7 days on the right (about 45%), each with the same time column.
- Event row: a grid of a 72 px time column (start time over duration, right-aligned mono) and a card filled with the member color, readable text on top: the title (base, 700) with a name badge (dot + name) on the right, then the visibility line (lucide icon + the exact label, `text-sm`). The title is never squeezed by the badge: the badge wraps under the title when space runs out.
- Calendar month and week views: the grid is ruled with hairlines; date numerals and hour labels are mono with `tabular-nums`; today is an accent disc (`aria-current="date"`). Event chips use the member fill with readable text and keep the name or initial in the accessible name.

## Wall display (T34, D-35)

A kitchen tablet at `/display/<token>`: Family events only, read-only, always on.

- Artifact type: kiosk. It is glanced at from a distance, has no keyboard and is rarely touched. Adjectives: calm, legible from across the room, private.
- Signature: the Pulse bar over a now line that is always in view.
- Size: `--display-root-size: clamp(1.25rem, 0.5rem + 1.25vw, 2rem)` on `html[data-wall-display]`, so every rem on the page grows: 24 px at 1280 wide, 32 px at 1920, 20 px at 390. `text-4xl` and larger stay banned. `DisplayRootSize` sets the attribute only while a display is on the page.
- Event titles are `text-2xl` in the sans face, on their own line: 36 px at 1280 wide. On a 10" tablet (about 217 mm wide, 1280 CSS px) that is a capital about 4.4 mm high, which is 5 arc minutes at 3 m, the limit for normal eyesight. Times and names (`text-sm`, 21 px) read from about 1.7 m. In Next 7 days in landscape, a title that fits shares its line (below). This is calculated, not yet tried on the device.
- Landscape from `lg` (1280x800 and 1920x1200): the page never scrolls. Date and clock, Pulse bar, two columns (55 / 45), footer. Each column scrolls inside itself.
- Portrait (800x1280 and 390x844): the columns stack and the page scrolls.
- Overflow: nobody scrolls a tablet on a wall. Today's all-day events stay between the heading and the part that scrolls: at most 2, cancelled ones last, in compact rows (title, "All day" and names on one line; a long title takes two, then an ellipsis). Any others are the first rows of the scrolling part, and "+1 more all day" (`ChevronUp` and the words) shows beside the heading while they are scrolled away. Each minute, unless it was touched in the last 30 s, Today returns to its last finished event with the now line under it, or, when all-day events are pinned and the rest of the day does not fit, to the now line itself, so the running and the next event fit at 1280x800. When no timed event is left today, "Nothing else today" stands in the line under the scrolling part, in place of "More below", so it is never cut off; the now line is then the last thing that scrolls, and when everything down to it fits, Today shows from its top, so the other all-day events use the empty space. A blank space at the end lets it scroll that far, so no row is cut in half at the top. Next 7 days returns to its top. "More below" (`ChevronDown` and the words) shows only while event rows are hidden below. The move is instant.
- Next 7 days (landscape from `lg`): dense rows, so more of the week shows. Title, time and names share one line when they fit; otherwise the title takes its own full-width line or lines, with time and names under it. No title is clamped or ends in an ellipsis, because this screen has no details view. A timed event within one day shows its whole range in two short lines ("10:00 AM –" over "11:00 AM"), never three; one that crosses days keeps the full card. Sizes do not change (titles `text-2xl`, times and names `text-sm`, day headings `text-lg`); the heading loses its 44 px height, rows are 4 px apart (in rem steps) and days stay 12 px apart. With short titles and one event a day, or one week-long event, the first 4 days show in full at 1280x800 and the first 5 at 1920x1200.
- Rows: the Event card without a control (not focusable, no details). Time and names sit under the title (except the dense and compact rows above); "Family" when no one is assigned. A repeating event says "repeats weekly" or "repeats monthly" to a screen reader, as text, because the row has no accessible name of its own. The names are there because there is no details view, and color is never the only cue.
- Highlight: as on the Pulse bar. "Show all" clears it, and it clears itself after 30 s.
- Footer: `House` and "Family events only" on the left; "Updated 8:05 AM" on the right, or `WifiOff` and "Offline, showing 8:05 AM". No toasts.
- Motion: the clock and now line change once a minute. Nothing animates continuously, which also spares the battery and limits screen burn-in. The dark palette suits a kitchen at night; it follows the device.
- Unavailable link: one centered sentence, no family data.

## Components and states

Hover only through Tailwind's `hover:` variant, never on a disabled control. One focus treatment: a 2 px `--ring` outline with a 2 px offset (inset for items that fill their container).

| Component | Default | Hover | Focus | Disabled | Selected |
| --- | --- | --- | --- | --- | --- |
| Button primary | accent fill, on-accent text, `rounded-control`, `min-h-11` | accent hover | ring | 50% opacity | none |
| + Event | primary, `rounded-full`, `min-h-12`, plus icon, the one `--shadow-float` | accent hover | ring | 50% opacity | none |
| Button outline | surface, 1 px control border, ink text | hover tint | ring | 50% opacity | none |
| Input, select, textarea | surface, 1 px control border, `min-h-11` | none | ring | page fill, 60% opacity | error: error border plus icon and text |
| Family Pulse column | surface, 4 px member color cap, name (`text-xs` 700), today's count (mono) | hover tint | inset ring | none | hover tint fill, 6 px cap, a check icon instead of the dot, 2 px accent rule at the bottom, `aria-pressed` |
| Event card | member fill, readable text, `rounded-control` | darker member fill (a 6% ink overlay) | ring | none | while a person is selected: their cards keep the fill; the others turn to the page color with muted ink (never lowered opacity) |
| Event card, read-only (`large`, wall display; `compact` for pinned all-day events, `dense` for Next 7 days) | member fill, title `text-2xl`, then time and names (`compact` and `dense`: on the same line in landscape, when `dense` only if they fit) | none | none (not a control) | none | as Event card |
| Private event card (viewer's own) | the hatch behind the card, lock icon | as card | as card | none | as card |
| Nav, sidebar | muted ink | hover tint, ink | inset ring | none | ink, 700, a 2 px accent rule on the left, `aria-current` |
| Nav, tab bar | muted ink, icon over label | none | inset ring | none | ink, 800, a 3 px accent rule on top, `aria-current` |
| Segmented controls | outline segments | hover tint | ring | none | accent-filled segment |
| Member chips, swatches | member color, readable text | none | ring | none | a check icon, not color alone |
| Empty state | lucide icon `size-5` muted, `text-base` 600 text, mono tag on the right | none | none | none | none |
| Scope choice (T21, `scope-choice.tsx`) | in `ResponsiveDialog`: native radios in choice rows, legend visually hidden (the dialog title names it), outline Cancel then primary Save or destructive Delete | choice rows: hover tint | ring on the radio and buttons | buttons 50% opacity while pending | choice rows: a 2 px accent rule and hover-tint fill; "This event" first and selected when offered |
| Repeat field (T21, `repeat-fields.tsx`) | native select, `min-h-11`, label above; "Ends on" date input with a `text-sm` muted hint, shown only when repeating | none | ring | none | error: FieldError with `CircleAlert` |
| Overlap notice (T22, `overlap-notice.tsx`) | a `<section>` on surface with a 1 px border, `rounded-control`, no shadow and no side stripe; a header line with a `TriangleAlert` icon (`text-warning`, `size-4`) and a `text-sm` 700 count heading; one row per pair, separated by hairlines: the two titles as text buttons (`min-h-11`, `min-w-11`, 600, left-aligned; a long unbroken title wraps) joined by "and" and "overlap", then the shared interval in mono figures and the people with a member-color dot (`aria-hidden`), and an outline "Dismiss" button. Dismiss lasts until reload, also through Month view and between Home and Calendar (one set for both); a clash at a new time shows again. Dismiss moves focus to the next row's Dismiss button, else the previous row's, else the schedule heading (the period title on Calendar, "Today" on Home; focusable by script only), and a held Enter dismisses one row (collapsed, focus goes to the Dismiss button of the row that takes its place). The button's accessible name carries the pair and the row's date and time. With two or more pairs it starts collapsed to one row, the soonest clash that has not ended (the first one if all have), and a "Show all" / "Show fewer" text button with a down or up chevron (`size-4`, `min-h-11`, `text-sm` 600) sits at the end of the header line; the open state is not stored and lasts only while the notice is mounted; no animation | titles and toggle underline | ring | none | none |

- The Pulse bar (`home/pulse-bar.tsx`) and the now line (`home/now-line.tsx`) are built (T34) and used by the wall display; Home gets them in T37. `compact` puts name and count on one line (44 px target) on a landscape screen from `lg`.
- Pulse bar rules: one column per member plus "Family" (gray). The viewer's own column shows "You" under the name. With more than 5 columns on a phone the bar scrolls sideways inside itself; the page never does.
- **Privacy rule (PRD section 4 wins over any mockup):** another adult's private events never appear in any form: no row, no hatch, no busy block, no count in the Pulse bar.
- Overlays: one modal on native `<dialog>` (`ResponsiveDialog`): a bottom sheet below `sm`, a centered dialog from `sm` up. Surface, 1 px rule, `rounded-panel`, backdrop of the ink at 45% (light) or the page color at 60% (dark).
- Toasts: surface, 1 px rule, `rounded-control`, no shadow.
- Repeating and cancelled occurrences (T21, D-20, D-24, D-27): list rows and week blocks show a lucide `Repeat` (`size-4`, `aria-hidden`) after the title, in the row's text color. Month chips and all-day bars draw no icon; every occurrence's accessible name ends with "repeats weekly" or "repeats monthly". A cancelled occurrence stays at its time: rows keep the member bar and show "Cancelled" (`text-sm`, 600, muted ink) before a struck, muted title; chips and blocks drop the member fill for the page color with a 1 px dashed rule, muted text, a small member-color dot, then "Cancelled" and the struck title. The details view says "Cancelled" above a struck title and offers no Edit. Meaning never rests on color: the word and the strike carry it.
- Imported events (T23, D-26, D-31 to D-34): events from a subscribed calendar follow the repeat-marker pattern. List rows and week blocks show a lucide `CalendarArrowDown` (`size-4`, `aria-hidden`) after the title, after `Repeat` when both apply, in the row's text color. Month chips and all-day bars draw no icon; the accessible name ends with "imported from <feed name>". No new color: an unassigned imported event is the CAL-6 gray like any unassigned family event. The details view adds a "Source" line under the visibility line (muted label, the icon plus "Imported from <feed name>", `text-sm`) and offers no Edit or Delete; in place of the members list it shows member chips with a muted hint and a primary Save, which assigns every date of the event.
- Calendar subscriptions (T23, Settings, between Preferences and Family): a hairline-separated list, no cards and no shadows. Each row: the feed name in 600, "Added by" and "Last refreshed" in muted ink with the time in mono tabular figures, and on failure an error line with `TriangleAlert` and text in the error token. The subscriber also gets Refresh now (outline, `RefreshCw` that spins only under `motion-safe` while pending), Rename (inline form, outline) and Remove (outline; the destructive button lives only inside the in-app confirm, which says the feed's events go too). Status changes are announced through `aria-live="polite"`. Empty state per the row above with `Link2`. The add form (name and link) uses the primary button, has two muted hint lines under the link field, shows refusals in the `TriangleAlert` error line, and reports what the first refresh did (#139): read with events, the success toast; read with no events, a warning toast that stays for 10 seconds; saved but not readable, an in-form error (`TriangleAlert`, text, `role="alert"`) and no toast, so it stays on screen and covers nothing on a phone. The fields clear whenever the calendar was saved, and the error goes once that calendar is removed or refreshes. Targets are `min-h-11`.
- Reminders (T24, D-40, D-43, Settings, after Calendar preferences): no cards, no shadows, no switch. The choice is a fieldset of three stacked native radios, each a 600 label over a `text-sm` muted line. The native selects (`min-h-11`) appear under the choice only when they apply, without animation. "Save reminders" is the one primary button. Below a hairline, "This device" has a `Bell` or `BellOff` (`size-4`, muted, `aria-hidden`), one status line announced through `aria-live="polite"`, and one outline button that keeps focus when its label changes. A failure adds a line with `TriangleAlert` and text in the error token. Where a device cannot show reminders, the line says why and there is no button. The words carry every state; the icon only repeats it. Copy states facts: no counts of missed events, no urging.

## Motion

- Durations: `--duration-fast: 150ms`, `--duration-normal: 200ms`. Easing: `--ease-out: cubic-bezier(0.23, 1, 0.32, 1)`, `--ease-exit: cubic-bezier(0.4, 0, 1, 1)`.
- What animates: `opacity`, `background-color`, `color` and the card bar width. No slide, scale or lift (the + Event button does not move on hover). Dialogs fade in with `@starting-style`.
- The now line updates once a minute without animation.
- Reduced motion: transitions are off.

## Iconography

- lucide (`lucide-react`) only. Stroke `--icon-stroke: 2`. Sizes: `size-4` inline and in the visibility line, `size-5` nav and toolbar. Icons next to text are `aria-hidden`.
- Visibility icons: Private `Lock`, Shared `Users`, Family `House`.
- Status icons: repeating `Repeat`, imported `CalendarArrowDown`, refresh `RefreshCw`, subscriptions empty state `Link2`, error `TriangleAlert`, reminders on `Bell` and off `BellOff`.
- App icon (T24): four rounded bars of the Family Pulse in member blue, green, orange and purple on the dark page color, inside the maskable safe circle. The source is `public/icons/icon.svg`; the PNGs and `src/app/apple-icon.png` are exported from it. It is a fixed image, so its hex values are the one place outside the tokens.

## Imagery and illustration

- None added. Photos stay as uploaded, cropped to a circle. No gradients, blobs or stock illustration. The hatch is the only pattern.

## Dark mode

- The dark palette is the look of the app on a device that asks for dark (`prefers-color-scheme: dark`, D-30). Light is the palette for every other device, including devices with no preference. Both are in scope and both meet the contrast gate. A manual switch in Settings is not decided yet (it would be a new product decision).
- Tokens: the light values are in `:root` (with `color-scheme: light dark`), and the dark values sit under `@media (prefers-color-scheme: dark)` in `src/app/globals.css`. The dark block overrides only the colour and shadow tokens that differ; spacing, radii, motion and fonts are shared. Components never branch on the mode: they use the same tokens, and the style guard bans the `dark:` variant.
- Every contrast pair in the Color section is checked in both modes by `src/lib/design/contrast.test.ts`, which reads the values from `globals.css`.
- Screenshots and the axe suite run in both modes (Playwright `colorScheme`).

## Accessibility

- Contrast: AA in both modes, verified by `src/lib/design/contrast.test.ts` against `globals.css` (text 4.5:1, control borders, member marks and the focus ring 3:1, text on every member color 4.5:1).
- Focus: a visible 2 px ring on every focusable element.
- Targets: 44 px for controls (`min-h-11`), 24 px minimum for every target; Pulse columns are 64 px tall.
- Color independence: member color always sits next to a name or initial; selection uses a check, weight or a rule; private uses the hatch plus a lock plus the label; errors use an icon and text.
- Reduced motion respected. No sideways page scroll at 390 px.
- Axe: `e2e/a11y.spec.ts` (WCAG 2.2 A and AA, zero violations) at 1280x800 and 390x844, in light and dark.
- Label in name (WCAG 2.5.3) and page titles (2.4.2) as before: event rows are named by title and shown time; every page keeps `<title>`.

## Tokens (target for `src/app/globals.css`, D-30)

```css
@theme inline {
  --font-display: var(--font-michroma), ui-sans-serif, system-ui, sans-serif;
  --font-sans: var(--font-jakarta), ui-sans-serif, system-ui, sans-serif;
  --font-mono: var(--font-jetbrains), ui-monospace, monospace;
  /* --color-<role>: var(--<role>) for every role below */
}
@theme {
  --text-xs: 0.75rem; --text-sm: 0.875rem; --text-base: 1rem; --text-lg: 1.125rem;
  --text-xl: 1.25rem; --text-2xl: 1.5rem; --text-3xl: 1.875rem; /* 4xl+ initial */
  --radius-*: initial; --radius-control: 0.75rem; --radius-panel: 1.5rem;
  --shadow-*: initial; /* the one shadow is the shadow-float utility below */
}
:root {  /* light (default) */
  color-scheme: light dark;
  --background: oklch(0.97 0.004 271.4); --surface: oklch(1 0 0);
  --accent: oklch(0.94 0.01 267.4); --foreground: oklch(0.136 0.007 285.5);
  --secondary-foreground: oklch(0.362 0.023 275); --muted-foreground: oklch(0.483 0.021 272);
  --border: oklch(0.898 0.013 271.3); --input: oklch(0.597 0.024 271);
  --primary: oklch(0.45 0.096 253.2); --primary-hover: oklch(0.397 0.085 253.7);
  --primary-foreground: oklch(1 0 0); --ring: var(--foreground);
  --hatch: oklch(0.955 0.007 268.5); --scrim: oklch(0.136 0.007 285.5 / 0.45);
  --float-shadow: 0 8px 20px -4px oklch(0.136 0.007 285.5 / 0.3);
  --success: oklch(0.469 0.108 151.5); --success-surface: oklch(0.955 0.035 150);
  --warning: oklch(0.508 0.105 71.9); --warning-surface: oklch(0.96 0.045 85);
  --destructive: oklch(0.5 0.182 29.5); --destructive-surface: oklch(0.955 0.025 25);
  --icon-stroke: 2;
  --display-root-size: clamp(1.25rem, 0.5rem + 1.25vw, 2rem);
}
@media (prefers-color-scheme: dark) {
  :root {
    --background: oklch(0.136 0.007 285.5); --surface: oklch(0.207 0.016 279.3);
    --accent: oklch(0.256 0.033 273.7); --foreground: oklch(0.967 0.004 271.4);
    --secondary-foreground: oklch(0.846 0.014 272.7); --muted-foreground: oklch(0.746 0.017 274.7);
    --border: oklch(0.296 0.022 277.6); --input: oklch(0.557 0.027 272.5);
    --primary: oklch(0.679 0.103 253.7); --primary-hover: oklch(0.714 0.093 254);
    --primary-foreground: oklch(0.136 0.007 285.5);
    --hatch: oklch(0.234 0.021 276.6); --scrim: oklch(0.136 0.007 285.5 / 0.6);
    --float-shadow: none;
    --success: oklch(0.8 0.182 151.7); --success-surface: oklch(0.27 0.05 152);
    --warning: oklch(0.837 0.164 84.4); --warning-surface: oklch(0.28 0.05 75);
    --destructive: oklch(0.711 0.166 22.2); --destructive-surface: oklch(0.27 0.06 22);
  }
}
@utility font-display-date { font-family: var(--font-display); letter-spacing: 0; }
@utility mono-figures { font-family: var(--font-mono); font-variant-numeric: tabular-nums; letter-spacing: 0.02em; }
@utility bg-hatch { background-image: repeating-linear-gradient(-45deg, var(--surface) 0 5px, var(--hatch) 5px 9px); }
@utility shadow-float { box-shadow: var(--float-shadow); }
```

The values above are copied from `src/app/globals.css`; the file is the source. Focus, motion and the shadcn aliases (`--card`, `--sidebar`, `--muted` and so on) are defined there too and resolve to the tokens above.

- Michroma is used only through the `font-display-date` utility, on the Home date header and page titles. The style guard allows that utility and bans `font-display` written as a bare class, so every use is named.
- The success, warning and error surfaces (message backgrounds) in the block above are provisional. The build issue sets their final values, and the contrast test checks them in both modes.
- Guard: `src/lib/design/style-guard.test.ts` fails on raw hex or color functions in components, palette classes, arbitrary values, default radii, text above `3xl`, any shadow but `shadow-float`, the `dark:` variant (components never branch on the mode) and `font-heading`. The Michroma utility is the one allowed display face.

## Slop audit

- Run 2026-12-09 for #92 on 36 screenshots, Swiss Transit. It stays on record. The Night Calendar audit runs on the build issue's screenshots, against the same checks.
- Passed in both modes on Swiss Transit: no serif; no shadows; mono only on times, numerals, hour labels and counts; no uppercase body or buttons; the hatch only on the viewer's private row; no light islands in dark; the sidebar is 220 px on surface; no sideways scroll on phones.
- Known risks for Night Calendar: a dark page with a steel-blue accent drifting into a generic "dark mode dashboard" look; member fills washing out the readable text; Michroma spreading beyond the date header and page titles.
- 2026-12-16, T23 (#78): the imported marker and the Calendar subscriptions list add no token, color, font or package. Only the refresh icon moves, and only under `motion-safe`; meaning is carried by the icon and the words "Imported from …", never by color.

- Run 2026-12-23 for #120 on 20 wall display screenshots (1280x800, 1920x1200, 800x1280, 390x844, light and dark). Passed: no clipped or overlapping text, both columns and the footer fit in landscape, muted cards stay legible, every card says who it is for, no sideways scroll. Fixed: titles were too small for 3 m, the next event was below the fold at 1280x800, corner notches on filled cards, uneven Pulse columns on phones. Accepted: a row can be cut at the bottom of a column, where "More below" says so; a long name is shortened in the Pulse bar on phones (its accessible name is whole).
- 2026-12-23, #140: dense rows in the wall display's Next 7 days add no token, color, font or package and change no text size. Days are told apart by the heading, its rule and the wider gap between days.

- Run 2026-12-23 for #79 (T24) on screenshots of the Reminders section (1280x800 and 390x844, light and dark: off, each event, digest, blocked) and of the whole Settings page. Passed: no clipping or sideways scroll, same headings, choice rows, selects and buttons as the neighbouring sections, a visible focus ring from the keyboard, no new token, font or package. Nothing needed fixing. Accepted: the native select arrow sits close to the right edge, as in every other select.

## Changelog

- 2026-12-23: Calendar subscriptions (#138): a second hint line under the link field. No new token.
- 2026-12-23: Wall display (#140): Next 7 days uses dense rows in landscape, so about twice as much of the week shows. Titles are never cut.
- 2026-12-23: Reminders (#79, T24; D-36 to D-43). The Reminders section in Settings (see Components and states), `Bell` and `BellOff`, and the app icon for the Home Screen. No new tokens.
- 2026-12-23: Wall display (#120): today's all-day events stay in view above the scrolling part of Today, in compact rows.
- 2026-12-23: Wall display added (T34, D-35, #120): the kiosk section above, `--display-root-size`, the large read-only event card, and the first build of the Family Pulse bar and the now line. Home is unchanged.
- 2026-12-09: Dark mode notes corrected to match the code: dark is under `prefers-color-scheme: dark`, light is in `:root`; the tokens block now copies `globals.css` in oklch.
- 2026-12-09: Night Calendar (D-30, the owner) specified, replacing the look in Swiss Transit (D-28). Dark is the default, light is the second palette. Michroma for the Home date header and page titles, Plus Jakarta Sans for text, JetBrains Mono for times. Member colors fill event cards; the steel-blue accent is the only other chromatic hue. Contrast for every pair in both modes is computed in this file. Built in this repo, in the order in `docs/tasks.md`.
- 2026-12-09: Rewritten for the Swiss Transit direction (D-28, the owner), replacing Wall Planner (D-17). Designed with Gemini and reviewed by Claude: timetable time column, Family Pulse bar, privacy hatch, now line, Plus Jakarta Sans and JetBrains Mono, achromatic slate with a near-black accent, light and dark mode. Built in #92, #97 to #100 (T25).
- 2026-12-04: First version (#54, D-17). Wall Planner direction, OKLCH tokens, Fraunces + Atkinson Hyperlegible Next, the masthead, the component state matrix, the contrast test and the style guard. Deviation from the plan: the sidebar sits on sunken, so its selected item is a surface fill with a 2 px ink rule on the left edge (a sunken fill would not show on a sunken sidebar).
- 2026-12-04: Every screen restyled (#54 parts 2 and 3): auth, onboarding, invite, Family, Settings, the calendar (month, week, agenda, the T15 scope switcher and member filter), the event dialogs, Home (T16) and the member chips. Destructive confirms (remove, revoke, delete, leave) use the destructive button. The slop audit was recorded. The style guard now covers every component folder.
- 2026-12-05: Event rows wrap the time under the title when both do not fit, so overnight titles stay readable on phones (#60).
- 2026-12-05: Axe suite added (#18, D-18). One finding, `label-content-name-mismatch`, fixed in the event rows and week headers; no token, color, label or icon changed.
- 2026-12-06: Recurring events (#76, T21; D-20, D-24, D-27). The Repeat field, the scope choice, the repeat marker and the cancelled occurrence style (see Components and states). No new tokens.
- 2026-12-09: Swiss Transit built (#92, T25), in light and dark mode following the device, as a 4-part stack. Recorded decisions: the sidebar sits on surface; `--scrim` as a token; `mono-figures` and `bg-hatch` utilities; the privacy mark on list rows, with a lock on week blocks; member colors as marks asserted at 3:1 in dark mode only.
- 2026-12-16: Calendar subscriptions (#78, T23; D-31 to D-34). The imported marker (`CalendarArrowDown`), the details Source line and assign form, and the Settings subscriptions list (see Components and states). No new tokens.
- 2026-12-21: Overlap notice (#77, T22; D-25). One new component row (see Components and states), above the week, agenda and Home schedule. No new tokens: `text-warning` on surface is a pair the contrast test already checks in both modes.
- 2026-12-23: Overlap notice (#77 review): long titles wrap and are left-aligned; dismissals last through Month view and end when the clash changes. No token change.
- 2026-12-23: Overlap notice (#77 review round 2): a dismissal on Home or Calendar holds on both until the page reloads. No token change.
- 2026-12-23: The add calendar form says what the first refresh did (#139), with the first warning toast in the app. No new tokens.
- 2026-12-23: Overlap notice (#137): Dismiss keeps keyboard focus (next row, previous row, then the schedule heading) and its accessible name carries the date and time. No token change.
- 2026-12-23: Overlap notice (#136): two or more pairs collapse to one row with a "Show all" toggle in the header line. No new tokens.
