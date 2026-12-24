# Family Calendar — Phase 1 Task List

Status: **v1.0 — approved 2026-11-23**. Every task, including T01, is built by G.O.A.T. AI on autopilot (D-01). Each task is one GitHub issue with the same number: **T01 = #1 … T20 = #20** in [Alseals1/family-calendar-app](https://github.com/Alseals1/family-calendar-app/issues). The issue's "Depends on" line is the source of truth for order; T20 is done by a person.

Every task is test-first (see [plan.md §6](plan.md#6-testing-strategy-tdd)): the **Tests first** list is written and committed failing before any implementation code. "Gate" marks items G.O.A.T. always gates (migration, auth/permissions, new dependency, CI).

Sizes follow G.O.A.T.: S, M, L (stacked PRs), XL (split first).

## Milestone 0 — Foundation

### T01 · Scaffold the app and the test harness — M
- **Depends on:** none · **Gate:** new dependencies, CI
- **Scope:** Next.js + TypeScript strict + Tailwind + shadcn/ui + Lucide; ESLint; Vitest + RTL; Playwright (desktop + phone projects); npm scripts `dev`, `build`, `start`, `lint`, `typecheck`, `test`, `test:db`, `test:integration`, `test:e2e`; `.nvmrc`; `.env.example`; skeleton README.
- **CI (needed by the autopilot):** `.github/workflows/ci.yml` runs on `pull_request` into `dev` with types `[opened, synchronize, reopened, edited, ready_for_review]` ("edited" so a re-targeted stack part is re-tested) and on `push` to `dev`; jobs: lint, typecheck, unit tests, build, Playwright (Chromium cached). `test:db` / `test:integration` steps are added in T02 once Supabase exists. Use `permissions: contents: read`.
- **Tests first:** a Vitest smoke test of a tiny util; a Playwright spec that loads `/` and sees the app name.
- **Done when:** every script runs green locally and in CI.

### T02 · Local Supabase and client helpers — S
- **Depends on:** T01 · **Gate:** new dependency (`@supabase/ssr`, `supabase-js`)
- **Scope:** `supabase init`, local config (Mailpit on), `lib/supabase/{client,server,middleware}.ts`, type generation script, `seed.sql` placeholder.
- **Tests first:** an integration test that connects to the local stack and gets a health response.
- **CI:** add `supabase/setup-cli`, `supabase start`, `npm run test:db` and `npm run test:integration` to the CI job, and run Playwright against the local stack from then on.
- **Done when:** `supabase start` + `npm run test:integration` pass locally and in CI; README has the local setup steps.

### T03 · Database schema migration — M
- **Depends on:** T02 · **Gate:** database migration
- **Scope:** all six tables, checks, composite FKs, indexes, `updated_at` triggers, profile-on-signup trigger, immutable `created_by`/`family_id` trigger (plan §4). RLS **enabled with no policies** (deny-all) until T04.
- **Tests first (pgTAP):** tables and columns exist; `end_time <= start_time` rejected; visibility/calendar_type mismatch rejected; child with `user_id` rejected; adult without `user_id` rejected; cross-family assignment rejected by FK; profile row created on signup; bad color rejected.
- **Done when:** `npm run test:db` passes; types regenerated.

### T04 · RLS policies, helper functions and the privacy suite — L
- **Depends on:** T03 · **Gate:** database migration, permissions
- **Scope:** helper functions, every policy in plan §4, avatars storage bucket policies. (RPCs come with the features that use them.)
- **Tests first (pgTAP)** — the PRD §8 privacy scenarios, plus:
  - B cannot select / update / delete A's private event, or select its assignments.
  - B can select A's shared and family events.
  - B can update and delete A's **family** event (D-03), but not A's shared or private ones.
  - A user in another family sees zero events of any visibility, zero members, zero invitations.
  - A user cannot insert an event with someone else's `created_by` or into another family.
  - Changing an event from shared to private hides it from B immediately.
- **Tests first (API level, `test:integration`):** the same core scenario with two real local users and supabase-js: B's REST query by A's private event id returns no row; B's update/delete affects 0 rows.
- **Done when:** both suites pass. This task is reviewed with extra care.

## Milestone 1 — Authentication

### T05 · Register, log in, log out, protected routes — M
- **Depends on:** T02, T03 · **Gate:** authentication
- **Scope:** `/register`, `/login`, logout action, middleware session refresh, route protection, redirect to `/onboarding` (no family) or `/calendar` (has family). Email confirmation required (AUTH-7); the confirmation link lands on `/auth/confirm`.
- **Tests first:** zod schemas (unit); redirect logic as a pure function (unit).
- **E2E:** register → confirm via the Mailpit email → onboarding; log out → `/calendar` redirects to `/login`; log in → lands correctly; wrong password shows an error.

### T06 · Password reset — S
- **Depends on:** T05 · **Gate:** authentication
- **Scope:** `/forgot-password`, email link, `/reset-password`, password change in Settings later reuses the form.
- **E2E:** request reset → read email from Mailpit → set new password → log in with it.

## Milestone 2 — Family

### T07 · Create a family (onboarding) — M
- **Depends on:** T04, T05 · **Gate:** database migration (RPC)
- **Scope:** `create_family` RPC; onboarding screen (family name, your display name, your color).
- **Tests first (pgTAP):** RPC creates family + owner adult; refuses a second family for the same user; unauthenticated call refused.
- **E2E:** new user creates "The Smiths" → lands on the family calendar → Family screen lists them as owner.

### T08 · Invite and accept a spouse — L
- **Depends on:** T07 · **Gate:** database migration, permissions
- **Scope:** `create_invitation`, `accept_invitation`, revoke; invite form on Family screen; `/invite/[token]` page that handles logged-out (register/login then return) and logged-in users; after creating an invite the inviter sees the link with a Copy button (no invite email, D-02); toasts "Invitation sent" / "Invitation accepted".
- **Tests first (pgTAP):** token hash stored, raw token not; any adult can update/delete a family event created by the other adult (D-03) — covered in T04; wrong email refused; expired refused; revoked refused; reuse refused; family-full refused; user already in a family refused.
- **E2E (two browser contexts):** A creates an invite and copies the link → B opens the link, registers with the invited email, accepts → both see each other on the Family screen.

### T09 · Family screen: members, child profiles, removal — M
- **Depends on:** T07 · **Gate:** database migration (remove/leave RPCs, storage)
- **Scope:** list adults and children; add / edit / delete child (name, color, optional photo ≤ 1 MB); change own color; owner removes an adult; leave family (D-05); revoke pending invites.
- **Tests first:** child form schema (unit); pgTAP for `remove_member` / `leave_family` rules and storage policies.
- **E2E:** add "Mia" (green) and "Leo" (orange); edit Mia's color; delete Leo; upload a photo.

## Milestone 3 — App shell

### T10 · App layout and navigation — S
- **Depends on:** T05
- **Scope:** sidebar (desktop) / bottom tab bar (mobile) with Home, Calendar, Family, Settings; page headers; toaster; empty states.
- **Tests first:** nav component renders the four items and marks the active one (component).
- **E2E:** navigation works at 1280×800 and 390×844; no horizontal scroll on phone.

## Milestone 4 — Events and calendar

### T11 · Event logic and server actions — M
- **Depends on:** T04
- **Scope:** zod event schema; `defaultEventTimes`; all-day conversion (D-08); create / update / delete server actions with assignments (replace set on update); range query; `applyScope`; `applyMemberFilter`; `eventColor` + `readableTextColor`.
- **Tests first (unit):** every function in plan §5, including rounding at :00/:29/:30/:59, end-before-start rejected, all-day dates stable in `America/Chicago` and `Asia/Tokyo`, multi-day events, scope rules for My / Family / All, filter by child, contrast ≥ 4.5.
- **Tests first (integration):** create → read back → update visibility → delete, as a real local user.

### T12 · Event form, details and delete — M
- **Depends on:** T10, T11
- **Scope:** create/edit form in a dialog (desktop) / bottom sheet (phone): title, date, start, end, all-day toggle, location, description, assigned members (chips with colors), visibility selector with the three plain-language labels; details view; delete with confirm (in-app dialog, not a browser `confirm()`); toasts.
- **Tests first (component):** defaults applied; all-day hides times; end-before-start shows an error and blocks submit; visibility labels exactly "Private — Only you", "Shared — You and your spouse", "Family — Visible to the family".
- **E2E:** create, view, edit, delete an event; create "Soccer Practice" assigned to Mia, Family visibility.

### T13 · Month view — M
- **Depends on:** T11, T12
- **Scope:** month grid, prev/next, today, select a date, tap a date to create, "+N more" overflow, colored event chips, multi-day bars.
- **Tests first (component):** correct grid for a month starting on Sunday vs Monday; event lands on the right day(s); today is highlighted.
- **E2E:** navigate months; tap a date → form opens with that date.

### T14 · Week and agenda views — M
- **Depends on:** T13
- **Scope:** week time grid on desktop, day-section list on phone (CAL-7); agenda list grouped by day for the next 30 days; view switcher that remembers the last view.
- **Tests first (component):** week boundaries; agenda grouping and ordering; all-day events shown above timed events.
- **E2E:** switch Month → Week → Agenda at both screen sizes.

### T15 · Scopes, member filters and the privacy E2E — M
- **Depends on:** T08, T14
- **Scope:** My / Family / All visible switcher; member filter chips in each member's color; consistent colors across views.
- **E2E (two contexts, PRD §8):** A creates Private, Shared and Family events → B sees Shared + Family under All visible and Family under Family Calendar, never the Private one; A switches Shared → Private and it disappears for B; filter by Mia shows only Mia's events.

## Milestone 5 — Screens

### T16 · Home screen — S
- **Depends on:** T14
- **Scope:** today's schedule, upcoming (7 days), family members row, quick "+ Event".
- **Tests first (component):** today/upcoming split, empty state.
- **E2E:** an event created for today appears on Home.

### T17 · Settings screen — M
- **Depends on:** T09, T10, T06
- **Scope:** account (email shown, change password), profile (name, photo, color), family (rename if owner, leave family), calendar preferences (week starts on, default view — stored on the profile), log out.
- **Tests first:** preferences schema (unit); pgTAP if new columns are added (gate: migration).
- **E2E:** change week start → month grid starts on Monday; log out.

## Milestone 6 — Hardening and release readiness

### T18 · Full regression, mobile and accessibility pass — M
- **Depends on:** T15, T16, T17
- **Scope:** run every PRD §8 criterion as one Playwright suite at both sizes; axe accessibility checks on each screen; fix findings.
- **Done when:** all 17 acceptance criteria pass in CI.

### T19 · README and deployment readiness — S
- **Depends on:** T18
- **Scope:** README sections required by the spec (overview, stack, install, env, Supabase setup, migrations, dev, testing, deployment); verify a clean clone runs with only the README.

### T20 · Production deploy — S · **owner-led**
- **Depends on:** T19, owner creates the hosted Supabase project and Vercel project
- **Scope:** apply migrations to the hosted project, set Vercel env vars, set Supabase auth redirect URLs and Resend SMTP (D-02), smoke test in production.
- **Note:** agents never run commands against a hosted project; the owner runs or approves each step.
- **Phase 1 close-out:** remove the "Phase 1 questions" section from `CLAUDE.md` and stop Claude's question watcher. From then on the owner answers G.O.A.T. questions again.

## Order and parallel work

```
T01 → T02 → T03 → T04 ─┬→ T07 → T08 ─────────────┐
            T05 ───────┤   T07 → T09 ─────────┐   │
            T05 → T06  └→ T11 → T12 → T13 → T14 ┴→ T15 → T16 ┐
            T05 → T10 ──────────↗                    T17 ──────┴→ T18 → T19 → T20
```

After T04 and T05, the family track (T07–T09) and the events track (T10–T14) can run in parallel.

## Phase 2 — proposed tasks

These are research proposals (from #76–#79), not Phase 1. They start only when the owner gives them a `prio:` label, after Phase 1 is complete (T20). Each one is one GitHub issue with the same number as its issue.

### T21 · Recurring events — L · **built (#76), in review**
- **Status:** built as a stack of three PRs (schema and RPCs; occurrence logic; UI), rules per D-27. Weekly and monthly, optional end date, edit and delete scopes, cancelled occurrences shown labelled.
- **Depends on:** T20 (Phase 1 close-out)
- **Gate:** migration, RLS (a private series and its exceptions stay private), D-04 changed by D-20
- **Scope:** edit one occurrence, this and following, or all; past occurrences stay as they were; an optional end date; a cancelled occurrence is shown labelled.

### T22 · Overlap warning for the events you can see — S · **proposed (#77)**
- **Depends on:** T21
- **Gate:** none (no migration, no new dependency)
- **Scope:** a visible flag in week, agenda and Home when two events the viewer can see overlap; never reveals a private event (a test covers this).

### T23 · Subscribe to school and activity calendars by link (read-only) — L · **built (#78), in review**
- **Depends on:** T21 (recurring feeds)
- **Gate:** new dependency (ICS parser), SSRF safety for user URLs, a refresh scheduler on the free tier
- **Scope:** read-only ICS subscribe; imported events are marked and de-duplicated on the event UID; a last-refreshed time is shown.
- **Built:** a 3-part stack (schema and RPCs; fetch and parse with `ical.js@2.2.1`; UI). Decisions D-31 to D-34. Refresh is on demand plus a browser refresh of the viewer's stale feeds (no cron); the SSRF guard is in `src/lib/feeds/safe-fetch.ts`.

### T24 · Reminder controls and a morning digest — L · **built (#79), in review**
- **Depends on:** T22 (not a hard dependency); D-21 and D-36 to D-43 (all Decided)
- **Gate:** three migrations, the `pg_cron` and `pg_net` extensions, permissions; production push keys and the app address are set by a person
- **Scope:** push reminders, chosen by each adult: Off (default), before each event, or a morning digest; one alert per event per adult; no nagging, no guilt wording. Email reminders are a separate issue (#148).
- **Built:** a 4-part stack (who is due; the sender; the device; Settings). How it works: `docs/plan.md` section 4 "Reminders". Sending stays off in production until a person follows README, "Turn on reminders in production".

### T25 · Swiss Transit design system, light and dark (D-28) — L · **owner-approved**
- **Depends on:** the `design/swiss-transit` docs PR (D-28, DESIGN.md) merged into `dev`
- **Gate:** none expected (fonts through `next/font/google`, no new package). A new dependency or a Settings theme switch is a question, not part of this task.
- **Scope:** switch every token in `src/app/globals.css` to DESIGN.md "Tokens", light and dark (`prefers-color-scheme`); swap Fraunces and Atkinson for Plus Jakarta Sans and JetBrains Mono; update the style guard (only `shadow-float` allowed) and the contrast pairs (both modes); restyle every screen and shared component to the new tokens in one go (shell, sidebar, tab bar, buttons, inputs, dialogs, toasts, calendar views, event form, Family, Settings, auth, onboarding, invite); mono with `tabular-nums` for times and dates; the privacy hatch on the viewer's own private events wherever events are listed. Remove the Wall Planner masthead. No Home layout change (that is T26).
- **Tests first:** contrast test covers every DESIGN.md pair in light and dark; style guard rejects shadows other than `shadow-float`; a token test checks the dark block exists.
- **E2E:** axe and the design spec run in light and dark at 1280×800 and 390×844; screenshots (`DESIGN_SCREENSHOTS=1`) in both modes reviewed by a subagent; the slop audit is recorded in DESIGN.md.
- **PR plan:** a stack: (1) tokens, fonts, dark mode, guard and contrast tests; (2) shell and shared components; (3) every screen. Merged together so the app never mixes two looks.

### T26 · Home in the Swiss Transit layout — M · **owner-approved**
- **Depends on:** T25
- **Gate:** none (no migration, no new dependency)
- **Scope:** DESIGN.md "Layout" and "Components" for Home: date header with week tag; Family Pulse bar (one column per member plus Family, today's count, "You" on the viewer's column; tap to highlight one person, others muted, a check on the selected column, "Show all" to clear); Today as a time column beside event cards with the member bar, name badge and visibility line; the now line; Next 7 days grouped by day; the calm "Nothing else today" state; + Event pill bottom right on phones, at the top of the sidebar on desktop; two columns on desktop.
- **Tests first (component):** Pulse counts and highlight; the viewer's "You"; another adult's private events never appear in a row or a count; empty-today state; the now line sits between past and upcoming events.
- **E2E:** tapping a person in the Pulse bar highlights their events on phone and desktop; the privacy E2E covers Home; axe in light and dark.
## Phase 3 — proposed integrations

Proposals from 2026-12-09, not scheduled. Like Phase 2, each starts only when the owner gives its issue a `prio:` label, and each follows D-29 (privacy for every integration) once D-29 is decided. Sizes are first guesses.

### T27 · Sports and activity app feeds — M · **proposed**
- **Depends on:** T23 (calendar links)
- **Gate:** none beyond T23's
- **Scope:** tested presets and instructions for TeamSnap, GameChanger, SportsEngine and Band calendar links; feeds arrive as Family events and can be assigned to a child; a changed or cancelled practice updates in place.

### T28 · School platforms, holidays and school breaks — M · **proposed**
- **Depends on:** T23
- **Gate:** none beyond T23's, unless a platform needs an account (then a question)
- **Scope:** presets for Google Classroom, Canvas, ParentSquare and district calendar links; a public-holiday feed for the family's country; school breaks shown as all-day Family events.

### T29 · Travel time and "leave by" — M · **proposed**
- **Depends on:** none
- **Gate:** an outside maps service and its free-tier limit (owner question); sends an event's location out (D-29)
- **Scope:** for an event with a location, show a "leave by" time from home or a chosen start; never for another adult's private event.

### T30 · Weather on outdoor events — S · **proposed**
- **Depends on:** none
- **Gate:** an outside weather service and its terms (owner question)
- **Scope:** a small forecast on events marked outdoor, for the next days only; sends only the place and date, never the title.

### T31 · Share an event — S · **proposed**
- **Depends on:** none
- **Gate:** none (Web Share API, no new package)
- **Scope:** share an event's title, time and place to iMessage, WhatsApp and so on through the phone's share sheet, with a copy fallback on desktop; only events the viewer can see.

### T32 · Read-only share link for a sitter or grandparent — M · **proposed**
- **Depends on:** D-22 and D-23 (people beyond the two adults)
- **Gate:** a new way to read events (RLS and a revocable token), permission gate
- **Scope:** a revocable read-only link to the Family calendar, or a chosen child's events; never private or shared events.

### T33 · Quick add from Siri Shortcuts and similar — S · **proposed**
- **Depends on:** none
- **Gate:** none
- **Scope:** an "add event" URL that opens the event form pre-filled (title, date, time, member); documented Siri Shortcut and Android steps.

### T34 · Kitchen display mode — L · **owner-approved (D-35), #120**
- **Depends on:** T26 (Swiss Transit Home)
- **Gate:** revocable display link (D-35), migration and permission gate
- **Scope:** a read-only, always-on Today and Next 7 days view for a tablet or smart display, in large type; Family events only.

### T35 · Forward an email, get draft events — L · **proposed, needs a decision**
- **Depends on:** a new decision allowing AI features (§9 kept them out of Phase 1)
- **Gate:** an inbound email service, an AI service, money and privacy (owner)
- **Scope:** forward a school newsletter or invite to a family address; the app proposes draft events for an adult to confirm; nothing is added without a confirm.

Chores and lists (Todoist, Apple Reminders, a grocery app) are listed in the PRD but have no task: they pull the app toward task management, so they wait until the owner wants them.

## Night Calendar (D-30) — the look, after Swiss Transit

Each task rebuilds part of the app in the look of DESIGN.md "Night Calendar" (D-30). Tests come first, as in the other tasks. Privacy (PRD section 4) wins over any mockup. T36 must land first; T37 to T39 can then run in parallel.

### T36 · Night Calendar tokens, fonts and dark-first palette — M · **proposed (D-30)**
- **Depends on:** the `design/dribbble-dark` docs PR (D-30, DESIGN.md) merged into `dev`
- **Gate:** none expected (Michroma through `next/font/google`, no new package). A new dependency or a manual theme switch is a question, not part of this task.
- **Scope:** switch every token in `src/app/globals.css` to DESIGN.md "Tokens (target)", dark in `:root`, light under `prefers-color-scheme: light`; add Michroma as `--font-michroma`; add the `font-display-date` utility; set the final success, warning and error surface values; update the style guard so it allows `font-display-date` and bans a bare `font-display`.
- **Tests first:** contrast test covers every DESIGN.md pair in dark and light, including the hatch pairs; style guard accepts `font-display-date` and rejects a bare `font-display`; a token test checks both palettes exist and the dark one is `:root`.
- **E2E:** the design spec and axe run in both modes at 1280x800 and 390x844.

### T37 · Home in the Night Calendar layout — M · **proposed (D-30)**
- **Depends on:** T36
- **Gate:** none (no migration, no new dependency)
- **Scope:** DESIGN.md "Layout" for Home, with the Michroma date header; Family Pulse bar restyled; event rows as member-filled cards with readable text; the + Event pill; the now line. This supersedes the Swiss Transit layout of T26.
- **Tests first (component):** the date header uses `font-display-date`; event cards are filled with the member color and the text is readable on it; another adult's private events never appear in a row, a fill, a hatch or a count.
- **E2E:** tapping a person in the Pulse bar still highlights their events on phone and desktop; the privacy E2E covers Home; axe in both modes.

### T38 · Calendar month, week and agenda in Night Calendar — L · **proposed (D-30)**
- **Depends on:** T36
- **Gate:** none
- **Scope:** the month and week grids and the agenda in DESIGN.md "Components and states": member-filled chips and blocks, hairline grid, mono times and hour labels with `tabular-nums`, today as an accent disc (`aria-current="date"`). Repeat and cancelled styles (T21) keep working unchanged.
- **Tests first (component):** chips keep the member name in the accessible name; cancelled occurrences keep the word and the strike; the today disc has `aria-current`.
- **E2E:** month, week and agenda at 1280x800 and 390x844, both modes; axe.

### T39 · Event dialogs, forms and Settings in Night Calendar — M · **proposed (D-30)**
- **Depends on:** T36
- **Gate:** none
- **Scope:** the sheets and dialogs (1.5 rem radius, scrim per DESIGN.md), inputs, the scope choice and repeat fields (T21), the Family and Settings lists, the auth and onboarding pages. Restyle only; no copy, labels or behaviour change.
- **Tests first (component):** the existing dialog, scope and repeat tests still pass unchanged; a style guard test covers the new radii.
- **E2E:** the existing flows run unchanged; axe in both modes.

### T40 · Night Calendar slop audit and screenshots — S · **proposed (D-30)**
- **Depends on:** T37, T38, T39
- **Gate:** none
- **Scope:** run the screenshot suite (`DESIGN_SCREENSHOTS=1`) in all four projects, review them against DESIGN.md "Slop audit" (Night Calendar risks: generic dark dashboard look, member fills washing out text, Michroma spreading beyond the date header and titles), and record the audit in DESIGN.md.
- **Tests first:** none new; the audit is a recorded review.
- **E2E:** the design spec and screenshots pass in all four projects.
