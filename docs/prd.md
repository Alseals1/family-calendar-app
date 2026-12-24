# Family Calendar — Product Requirements (Phase 1 MVP)

Status: **v1.0 — approved by the owner 2026-11-23; all decisions D-01 to D-12 are Decided** (see [Decisions](#11-open-decisions)).
Last updated: 2026-11-23.

## 1. Vision

A private family scheduling app. Each adult has a personal calendar and controls which of their events the other adult can see. The family shares one calendar for household events and the children's activities.

> Help families coordinate their schedules while keeping control over personal calendar privacy.

It should feel like a clean, modern family organizer, not a business productivity tool.

## 2. Users

| User | Has a login? | What they do |
| --- | --- | --- |
| Adult (e.g. husband, wife) | Yes, own account | Owns a personal calendar, creates family events, manages child profiles |
| Child | No | A profile with a name and color. Events are assigned to them. |

Phase 1 allows **two adult accounts per family**. The data model must allow more adults later.

## 3. Goals and non-goals

**Goals for Phase 1**
- Two adults can each sign up, form one family, and see each other's shared events and all family events.
- Private events stay private, **enforced by the database** (Row Level Security), not just hidden in the UI.
- Fast event creation on a phone.
- Runs entirely on free tiers (Supabase Free, Vercel Hobby, GitHub).

**Non-goals for Phase 1** are listed in [section 9](#9-out-of-scope-phase-1).

## 4. Visibility model (the core rule)

| Visibility | Label in the UI | Who sees the event | Which calendar |
| --- | --- | --- | --- |
| `private` | Private — Only you | Only the creator. Other adults get **nothing**: no row, no title, no time, no "busy" block, no assignments. | Creator's personal calendar |
| `shared` | Shared — You and your spouse | The creator and every other adult in the family | Creator's personal calendar (shown to the spouse under "All visible") |
| `family` | Family — Visible to the family | Every adult in the family | Family calendar |

Rules:
- Visibility is enforced in Postgres with RLS. A user calling the Supabase API directly, with their own token, must not be able to read a private event they did not create, or its assignments.
- `calendar_type` is derived from visibility: `family` visibility means the family calendar; `private` and `shared` mean the creator's personal calendar. The database rejects any other combination. *(D-07.)*
- Changing an event's visibility takes effect immediately for every query.

## 5. Functional requirements

IDs are referenced by tasks and tests.

### 5.1 Authentication
- **AUTH-1** Register with full name, email and password.
- **AUTH-2** Log in and log out.
- **AUTH-3** Reset a forgotten password by email link.
- **AUTH-7** New accounts confirm their email address before first login. Auth emails go through Resend (custom SMTP in Supabase) in production and Mailpit locally (D-02).
- **AUTH-4** Sessions persist across reloads. All app routes require a session; unauthenticated visits go to `/login`.
- **AUTH-5** After login: go to the calendar if the user belongs to a family, otherwise to family setup.
- **AUTH-6** A user can never read or change another family's data.

### 5.2 Family management
- **FAM-1** Create a family with a name. The creator becomes the family **owner** and its first adult member.
- **FAM-2** Invite another adult by email address. The invite is a single-use link that expires after 7 days. The inviter copies the link and sends it themselves (text, chat); the app sends no invite email (D-02).
- **FAM-3** Accept an invitation. Only the account whose email matches the invite can accept it. Accepting is refused when the family already has the maximum number of adults (2 in Phase 1).
- **FAM-4** View family members (adults and children).
- **FAM-5** Remove a member. The owner can remove another adult; any adult can remove a child profile; an adult can leave a family. *(D-05.)*
- **FAM-6** Revoke a pending invitation.
- **FAM-7** One family per user in Phase 1. *(D-06.)*

### 5.3 Family member profiles
- **MEM-1** Any adult can create, edit and delete child profiles: name, optional photo, calendar color.
- **MEM-2** Children have no email or password.
- **MEM-3** Every member has a calendar color; adults can change their own color.
- **MEM-4** Optional profile photo, small image upload (up to 1 MB, jpg/png/webp). Members without a photo show initials.

### 5.4 Events
- **EVT-1** Fields: title (required), description, start date/time, end date/time, all-day flag, location, assigned members (0..n), visibility, calendar type, created by, created at, updated at.
- **EVT-2** Create, view details, edit, and delete events.
- **EVT-3** Assign an event to one or more family members, including children.
- **EVT-4** All-day events, single or multi-day.
- **EVT-5** Validation on the client **and** on the server **and** by database constraints: title required, end must be after start.
- **EVT-6** Display in the viewer's local time zone. Timestamps are stored in UTC (`timestamptz`). All-day events are stored as calendar dates so they never shift a day across time zones. *(D-08.)*
- **EVT-7** Defaults: start = now rounded up to the next 30 minutes; duration 1 hour; visibility = Family when created from the Family calendar, otherwise Private. *(D-09.)*
- **EVT-8** Edit and delete rights: the creator can always edit or delete their own events. Any adult in the family can edit or delete a **family** event (D-03). Private and shared events can be changed only by their creator.
- **EVT-9** Weekly and monthly repeats with an optional end date; edit or delete one, this and following, or all (D-20, D-24, D-27).

### 5.5 Calendar
- **CAL-1** Month, week and agenda (list) views.
- **CAL-2** Previous / next, jump to today, select a date.
- **CAL-3** Click or tap a date (or the "+" button) to create an event on that date.
- **CAL-4** Scope switcher:
  - **My Calendar**: my own private and shared events.
  - **Family Calendar**: family events.
  - **All visible**: everything I am allowed to see (my events, my spouse's shared events, family events).
- **CAL-5** Filter by family member (show events assigned to the selected members; adults' own personal events count as theirs).
- **CAL-6** Color coding is consistent across calendar cells, event cards, agenda rows and filter chips. Event color = the first assigned member's color; unassigned family events = gray; unassigned personal events = the creator's color. Text color is chosen automatically for readable contrast (WCAG AA 4.5:1).
- **CAL-7** Works on phones (390 px wide) without feeling cramped. On phones the week view becomes a list of seven day sections instead of a 7-column grid.

### 5.6 App screens
- **UI-1** Navigation: Home, Calendar, Family, Settings. Sidebar on desktop, bottom tab bar on mobile.
- **UI-2** Home: today's schedule, upcoming events (next 7 days), family members, quick "+ Event" button.
- **UI-3** Calendar: navigation, view selector, scope switcher, member filters, "+ Event" button.
- **UI-4** Family: adults, children, invite, member management.
- **UI-5** Settings: account (email, password change), profile (name, photo, color), family (name, leave family), calendar preferences (week starts on Sunday/Monday, default view), reminders (Phase 2: each adult's own choice, D-40), log out.
- **UI-6** Toasts for: event created / updated / deleted, invitation sent, invitation accepted, errors.

## 6. Non-functional requirements
- **NFR-1 Security**: RLS on every table; no service-role key in the browser or the repo; secrets only in environment variables; `.env.example` committed.
- **NFR-2 Privacy tests** must pass before the MVP is done (section 8).
- **NFR-3 Mobile-first**, responsive from 360 px to desktop.
- **NFR-4 Accessibility**: keyboard reachable, labelled form fields, AA color contrast.
- **NFR-5 Free tier**: stay inside Supabase Free (500 MB database, 1 GB storage, 50k monthly active users) and Vercel Hobby. Note: Supabase pauses a free project after about a week without activity.
- **NFR-6 Code quality**: TypeScript strict, no unexplained `any`, small modular components, lint and type check clean.
- **NFR-7 Extensible**: the schema allows more adults, and later Phase 2/3 features (sync, recurrence, conflicts) without a rewrite.

## 7. Key user flows
1. **Onboarding**: register → confirm email → no family → "Create family" → family calendar.
2. **Spouse joins**: owner creates an invite and texts the link → spouse opens link → registers or logs in with the invited email → accepts → family calendar.
3. **Kid's activity**: tap Saturday → "Soccer Practice", 9:00–10:00, location "Soccer Field", assign Child 1, visibility Family → shows in green on both adults' family calendars.
4. **Private appointment**: create "Doctor", Private → visible to me only; my spouse's calendar and API return nothing.
5. **Share one event**: change "Work dinner" from Private to Shared → it appears for my spouse under "All visible".

## 8. Acceptance criteria (MVP done)
The MVP is complete when all of these are true and demonstrated by passing tests:

1. A user can register and log in. *(E2E)*
2. A user can create a family. *(E2E + DB)*
3. A user can invite their spouse. *(E2E)*
4. The spouse can join the family. *(E2E, two browsers)*
5. Parents can create child profiles. *(E2E)*
6. Users can create personal events. *(E2E)*
7. Users can create family events. *(E2E)*
8. Users can assign events to children. *(E2E + DB)*
9. Users can mark events as private. *(E2E + DB)*
10. Users can share selected events. *(E2E + DB)*
11. Users can view the family calendar. *(E2E)*
12. Users can filter by family member. *(unit + E2E)*
13. Users can view month, week and agenda calendars. *(component + E2E)*
14. Users can edit and delete events. *(E2E + DB)*
15. Private events are protected by database-level security. *(pgTAP + API-level test)*
16. The app works on desktop and mobile. *(E2E at 1280×800 and 390×844)*
17. The project runs locally using the README. *(manual check from a clean clone)*

**Privacy scenarios (must pass, at the database and the API level):**
- A creates a **private** event; B (same family) cannot select it, its assignments, or update/delete it, by any query.
- A creates a **shared** event; B can view it.
- A creates a **family** event; A and B can both view it.
- A user from **another family** sees none of A's events of any visibility.

## 9. Out of scope (Phase 1)
- **Phase 2**: conflict detection, scheduling recommendations, Google / Apple calendar integration, external sync, advanced recurring events, school calendar imports (built as read-only calendar links by T23, #78; D-26, D-31 to D-34), reminders by push with an optional morning digest (T24, #79; D-21, D-36 to D-43; email later, #148).
- **Phase 3**: AI assistant, smart recommendations, travel time, schedule optimization, childcare coordination, AI event suggestions, and these integrations (proposed 2026-12-09; tasks T27–T35 in `docs/tasks.md`; every one follows D-29):
  - *Bring events in:* youth sports and activity apps (TeamSnap, GameChanger, SportsEngine, Band) and school platforms (Google Classroom, Canvas, ParentSquare, district calendars) by calendar link, on top of T23; public holidays and school breaks.
  - *Help the family act:* travel time and "leave by" from an event's location; weather on outdoor events.
  - *Share and add quickly:* send an event through the phone's share sheet; a read-only link for a sitter or grandparent (waits for D-22); an "add event" link for Siri Shortcuts and similar.
  - *Bigger bets:* a read-only kitchen display mode for a tablet or smart display; forward an email and get draft events back (an AI feature, needs its own decision); chores and lists (Todoist, Apple Reminders, a grocery app), the weakest fit.
- Also not in Phase 1: push notifications, email reminders, child logins, more than one family per user, more than 2 adults per family (schema-ready only), native mobile apps.

## 10. Free-tier constraints to remember
- Supabase's built-in email sender is for testing only: it is heavily rate-limited and (as of my knowledge, to be verified when we connect the project) only delivers to addresses on the Supabase project team. Real sign-up confirmation, password reset and invite emails in production need a custom SMTP provider (e.g. Resend's free tier). Decided in D-02: Resend free tier for auth emails; invites are links, not emails.
- Vercel Hobby is for personal, non-commercial use. Fine for a private family app; a paid plan is needed if this becomes a commercial product.
- A Supabase free project pauses after about 7 days of no activity, and has no automatic backups you can restore yourself.

## 11. Open decisions

The decision log. Agents build only on **Decided** rows. A new decision is added here by the owner before it is built.

| ID | Decision | Recommendation | Status |
| --- | --- | --- | --- |
| D-01 | Who builds the tasks | All tasks, including the scaffold, go through G.O.A.T. AI as GitHub issues | **Decided** 2026-11-23 |
| D-02 | How invitations and auth emails are delivered | Invites: copyable single-use link, no email. Auth emails (confirmation, password reset): Resend free tier via Supabase custom SMTP in production; Mailpit locally | **Decided** 2026-11-23 |
| D-03 | Can the other adult edit/delete **family** events they did not create? | Yes, any adult in the family | **Decided** 2026-11-23 |
| D-04 | Any recurrence in Phase 1? | None; schema leaves room for Phase 2 | **Decided** 2026-11-23 |
| D-05 | Removal rights: owner removes adults; any adult manages children; an adult can leave. When an adult leaves, their private/shared events in that family are deleted and their family events stay. | As written | **Decided** 2026-11-23 |
| D-06 | One family per user in Phase 1 | Yes | **Decided** 2026-11-23 |
| D-07 | `calendar_type` derived from visibility (family ⇔ family calendar), enforced by a DB check | Yes | **Decided** 2026-11-23 |
| D-08 | All-day events stored as dates (start date at 00:00 UTC, exclusive end date) and shown without time-zone shifting | Yes | **Decided** 2026-11-23 |
| D-09 | Default visibility Private outside the Family calendar | Yes | **Decided** 2026-11-23 |
| D-10 | "Shared" means shared with **all** adults in the family (= the spouse in Phase 1). Per-person sharing waits for >2 adults. | Yes | **Decided** 2026-11-23 |
| D-11 | Custom calendar UI built with `date-fns` instead of a calendar library (better mobile layout, easier to test, no license issues) | Yes | **Decided** 2026-11-23 |
| D-12 | Test stack: Vitest + React Testing Library (unit/component), pgTAP via `supabase test db` (RLS), Playwright (E2E) | Yes | **Decided** 2026-11-23 |
| D-13 | Member color palette (onboarding, children, settings, event colors) | Fixed list of 8 named colors, lowercase hex: Blue `#2563eb` (default), Green `#16a34a`, Orange `#ea580c`, Purple `#9333ea`, Red `#dc2626`, Teal `#0d9488`, Pink `#db2777`, Amber `#ca8a04`. No gray (reserved for unassigned family events, CAL-6). Members may share a color. | **Decided** 2026-11-25 by Claude for the owner (Phase 1), #7 |
| D-14 | Is Radix (behind shadcn Dialog/Sheet) covered by the approved "shadcn/ui" dependency? | Yes: the Radix package(s) the shadcn CLI installs for the `radix-nova` style are covered, named with exact versions in each plan. Phone bottom sheet = shadcn `Sheet` (`side="bottom"`), not `Drawer` (`vaul` not covered). No shadcn `Calendar` (`react-day-picker`, conflicts with D-11): use native date/time inputs. `@hookform/resolvers` counts with react-hook-form. Anything else (e.g. `vaul`, `cmdk`, `react-day-picker`, another UI kit) needs the owner first. | **Decided** 2026-12-03 by Claude for the owner (Phase 1), #12 |
| D-15 | What happens when the family owner leaves (FAM-5 / D-05)? | If another adult remains, ownership (`families.created_by`) passes to them in the same `leave_family` transaction. If the leaver is the last adult, the family is deleted with everything in it (children, events, assignments, invitations, the family's avatar photos). The in-app confirm states in plain words which case applies before the person confirms. D-05 applies to the leaver in both cases. A family is never left without an owner. | **Decided** 2026-12-04 by Claude for the owner (Phase 1), #9 |
| D-16 | Default view (T17) vs. remembered last view (T14): which view does `/calendar` open? | Order: `?view=` in the URL → the last-view cookie `fc_calendar_view` → `profiles.default_view` (`month`/`week`/`agenda`, default `month`) → `month`. Saving a changed default view in Settings sets the cookie to that view, so the next visit opens it; after that the last view is remembered (T14). T17 waits for T14. `profiles.week_starts_on` (0 = Sunday default, 1 = Monday) drives the month and week grids. | **Decided** 2026-12-04 by Claude for the owner (Phase 1), #17 |
| D-17 | Look and feel for the redesign (#54, `DESIGN.md`): design direction, brand words, app accent, how screenshots reach the PR, references | Direction A, Wall Planner: ink and paper chrome, ruled lines instead of cards, Fraunces for titles and date numerals, Atkinson Hyperlegible Next for body text, a 2 px ink-rule masthead. Brand words: calm, warm, trustworthy, private, quick. App accent: achromatic warm ink oklch(0.25 0.02 55), so colour only ever means a person (D-13). Screenshots: opt-in Playwright spec (`DESIGN_SCREENSHOTS=1`) writing to gitignored `test-results/`, reviewed by a subagent; no committed baselines. References: none given; the printed kitchen wall planner is the reference. Fonts only through `next/font/google`. | **Superseded** 2026-12-09 by D-28 (was Decided 2026-12-04 by Claude for the owner, #54) |
| D-18 | May T18 add `@axe-core/playwright` as a dev dependency for automated accessibility checks (#18)? | Yes, option A: `@axe-core/playwright@4.14.1`, exact version, **devDependency only**, used only inside the Playwright tests. It is never imported by the app or shipped to the browser. It brings `axe-core` ~4.14.1. Both are MPL-2.0 and used unmodified. No new runtime dependency. Fallback B (hand-written checks) and C (drop automated checks) are not taken. | **Decided** 2026-12-05 by Claude for the owner (Phase 1), #18 |
| D-19 | Which features are in Phase 2? | All the features in the Phase 2 list in §9 (conflict detection, scheduling recommendations, Google / Apple calendar integration, external sync, advanced recurring events, school calendar imports). Phase 3 (§9) stays out. Phase 2 starts after Phase 1 is complete (T20). | **Decided** 2026-12-05 by the owner (#76–#79 research) |
| D-20 | Are recurring events in Phase 2? (D-04 covers Phase 1 only) | Yes. Recurring events are in Phase 2: edit one occurrence, this and following, or all; past occurrences stay as they were; an optional end date; a cancelled occurrence is shown labelled. Rules beyond daily, weekly and monthly, and the first scope, are still to be set in #76. | **Decided** 2026-12-05 by the owner (#76) |
| D-21 | Are reminders (push and email, §9 "also not in Phase 1") in Phase 2? | Yes. Reminders are in Phase 2, as set out in #79: a per-person frequency, an optional morning digest, one alert per event per adult, no nagging and no guilt wording. | **Decided** 2026-12-05 by the owner (#79) |
| D-22 | Can family members beyond the two adults be on the family calendar (grandparents, babysitters)? | **Open**, parked on the backlog. The owner wants to think it through before deciding. It changes who can see what, so it waits for the owner. Roles and access are in D-23. | **Open** |
| D-23 | What can each role see and edit? | **Open**: the owner will define the roles and their access in a separate decision. | **Open** |
| D-24 | Which repeats are in the first Phase 2 recurring release (#76)? | Weekly and monthly repeats, with an optional end date. Daily repeats wait for a later issue. The owner did not choose, so the recommended option was applied; the owner can change it. | **Decided** 2026-12-05 by Claude for the owner (Phase 1 rule), #76 |
| D-25 | What counts as an overlap (#77)? | A warning is shown only when two events the viewer can see share a person: the same adult, or the same child. Two different children never flag each other, and a warning never reveals an event the viewer cannot see. Clarified 2026-12-22 by the owner (#77): an event counts for the people it is assigned to; the creator counts as a person only for a personal event with nobody assigned, so one adult's two personal events for two different children do not flag. | **Decided** 2026-12-05 by the owner, #77; clarified 2026-12-22 |
| D-26 | Who sees an event imported from a school or activity calendar (#78), and can it be assigned to a child? | Every adult in the family sees it, as with a family event. It is read-only, marked as imported, and can be assigned to a child. The owner did not choose, so the recommended option was applied; the owner can change it. | **Decided** 2026-12-05 by Claude for the owner (Phase 1 rule), #78 |
| D-27 | Recurring events (#76): what happens to a monthly repeat on the 29th to 31st; what "this and following" and "all events" remove; whether one-off changes on later dates survive a series edit? | (1) A monthly repeat skips months without that day, as RFC 5545 and Google Calendar do. (2) "This and following" ends the series the day before; "all events" deletes the whole series, past occurrences included. (3) One-off changes and cancellations on later dates are kept when the edited series still falls on that date, and dropped when it no longer does. The plan's defaults in the #76 question are accepted. | **Decided** 2026-12-06 by Claude for the owner (Phase 1 rule), #76 |
| D-28 | New look and feel, replacing D-17 (Wall Planner) | Direction "Swiss Transit", designed with Gemini and chosen by the owner: the family's day reads like a railway timetable, time is the anchor and colour only ever means a person. Fonts (Google Fonts via `next/font/google`): Plus Jakarta Sans 500–800 for titles, event names and buttons; JetBrains Mono 500–600 for times, durations, dates and counts only, with tabular numerals. Colour: achromatic chrome (white canvas, light slate page, hairline borders, slate ink text in three strengths, all WCAG AA); one accent, near-black obsidian, for the + Event button, the active tab and the now line; no brand hue. D-13 member colours and the CAL-6 gray are unchanged and used only as data. Home (phone): date header with week tag; a Family Pulse bar with one column per member plus Family (colour strip, name, today's count; the viewer's column says "You"), where tapping a column highlights that person's events and turns the others' text muted gray (never lowered opacity) with a check icon on the selected column; Today as a mono time column beside event cards (4 px member-colour left bar, title, name badge, visibility icon plus the exact PRD §4 label) with a now line; Next 7 days grouped by day; a calm "Nothing else today" state; + Event as a pill bottom right above the tab bar. Desktop: 220 px sidebar with + Event at the top, header and Pulse bar across the top, Today and Next 7 days as two columns. Signature: private events carry a faint diagonal hatch and a lock icon. Rules: separation by hairlines and the colour bar, no card shadows; text 12 px minimum on phones; uppercase mono only for times and dates; light and dark mode, following the device setting (a manual switch in Settings is not decided); 44 px targets; colour never the only cue. Privacy (§4 wins over any mockup): another adult's private events never appear in any form. `DESIGN.md` holds the full spec and tokens for both modes. It is built in one migration issue (tokens, style guard, contrast tests and every screen together); no screen is restyled on its own before that. | **Decided** 2026-12-09 by the owner. The look is superseded by D-30; the rest of this row (privacy, colours, targets) still stands. |
| D-29 | Privacy rule for every integration (Phase 3 list in §9) | Anything that sends events out (calendar sync, sharing, share links, a display mode, reminders, travel or weather lookups) leaves out another adult's private events completely, as the app does: no title, no time, no busy block. Anything that brings events in arrives as a Family event by default, assigned to no one until an adult assigns it. Location and event text go to an outside service only when the feature needs them, and the plan names the service. A paid plan or a new account is a question for the owner. | **Decided for reminders only** 2026-12-23 by the owner, #79 (D-39); the rest stays **Proposed** 2026-12-09 by Claude and waits for the owner |
| D-30 | New look and feel, replacing the look of D-28 (Swiss Transit) | Direction "Night Calendar", modelled on the Dribbble shot "Dark Mode UI Design for Mobile Calendar App" (Joe Folino) at the owner's request. Dark is the default palette; light is the second palette, used when the device asks for light. Colours: near-black slate page (#08080b in dark), a steel-blue accent (#6a9bd6 in dark, #2b5789 in light) for the + Event button, the active tab and the now line; the accent is never a member colour. D-13 member colours and the CAL-6 gray are unchanged, and now fill event cards with readable text on top (they also mark people). Fonts (Google Fonts via `next/font/google`): Michroma for the Home date header and page titles only; Plus Jakarta Sans 500–800 for text; JetBrains Mono for times, durations, dates in lists and counts. Shape: rounder cards (0.75 rem) and sheets (1.5 rem). Kept from D-28: the Family Pulse bar, the privacy hatch and lock, the now line, the 44 px targets, the visibility labels, the 12 px minimum and colour never the only cue. Privacy (§4 wins over any mockup): another adult's private events never appear in any form. `DESIGN.md` holds the full spec and tokens for both modes; the change is built by the issues linked from the backlog, test first, and no screen is restyled on its own before its issue lands. | **Decided** 2026-12-09 by the owner (chat), recorded by Claude |
| D-31 | How do subscribed calendars (#78) refresh? | "Refresh now" (at most once per 5 minutes per feed), plus an automatic refresh from the browser after Home or Calendar loads, for the viewer's own feeds older than 6 hours. No cron, no service-role key, no deployment setting. A feed whose subscriber never opens the app goes stale, and the UI shows its age. | **Decided** 2026-12-16 by Claude for the owner (Phase 1 rule), #78 |
| D-32 | Who controls a subscribed calendar (#78)? | Only the adult who added a feed sees its URL and can refresh, rename or remove it. The other adult sees its name, who added it, when it was last refreshed and its events. When the subscriber leaves or is removed, their feeds and imported events are deleted. | **Decided** 2026-12-16 by Claude for the owner (Phase 1 rule), #78 |
| D-33 | New dependency for reading calendar links (#78) | `ical.js@2.2.1`, exact version, MPL-2.0, no dependencies, used unmodified, server-side only. Approved by the owner. | **Decided** 2026-12-16 by Claude for the owner (Phase 1 rule), #78 |
| D-34 | Assignment scope and limits for imported events (#78) | Assigning a repeating imported event applies to every date of that event (same feed and UID), including dates added by later refreshes. It goes away only if the event leaves the feed. The expansion window is −60 to +400 days, with 10 feeds per family and 2,000 events per feed. Imported events are gray until assigned (CAL-6), read-only for everyone, and inbound only. | **Decided** 2026-12-16 by Claude for the owner (Phase 1 rule), #78 |
| D-35 | Kitchen display mode (T34): in scope now, although §9 lists it under Phase 3 and D-19 keeps Phase 3 out? How does the tablet sign in? | Kitchen display mode (T34) moves into scope now. The display shows Family events only, through a revocable display link. Any adult creates or revokes a link in Settings; a family has at most 3 active links; only the SHA-256 of the token is stored. The link reads only the Family events of a window near now, with no notes, places, creators or emails, and gives no hint that a Private or Shared event exists. The tablet holds no adult session. | **Decided** 2026-12-21 by the owner (chat); link details 2026-12-22 by Claude for the owner (Phase 1 rule), #120 |
| D-36 | Reminders (#79): what checks for due reminders, and how it reaches the app? | Supabase Cron (`pg_cron`) checks every 5 minutes inside Postgres. Only when something is due does it call one app route, through `pg_net`, with a one-time ticket that is stored only as a hash. No service-role key, no paid plan, no new account. | **Decided** 2026-12-23 by the owner, #79 |
| D-37 | Reminders (#79): what may the sender see? | Only which devices to wake: no title, time, count or name. The push message is empty. The device then loads its own text as the signed-in adult, under normal Row Level Security. | **Decided** 2026-12-23 by the owner, #79 |
| D-38 | Reminders (#79): push, email or both? | Push first. Email reminders are a separate later issue (#148), for the owner to prioritise. | **Decided** 2026-12-23 by the owner, #79 |
| D-39 | Reminders (#79): what does an alert say about a private event? (D-29 for reminders) | The adult's own private event shows as "Private event, 4:00 PM", without its title, because a lock screen can be read by others. Another adult's private event is left out completely: no wake-up, no text, no count. | **Decided** 2026-12-23 by the owner, #79 |
| D-40 | Reminders (#79): what can each adult choose? | One choice: Off (default), Before each event, or Morning digest. Before each event: 10 minutes, 30 minutes (default), 1 hour or 1 day ahead; an all-day event alerts at the morning hour of its first day. The digest comes at 6, 7 (default), 8 or 9 AM in the adult's own time zone, and not on an empty day. No daily cap. | **Decided** 2026-12-23 by Claude for the owner (Phase 1 rule), #79 |
| D-41 | Reminders (#79): which events is an adult reminded about? | Every event the adult can see, except those that are only the other adult's: assigned only to them, or their own unassigned shared event (the D-25 rule for whose event it is). A child's event and an unassigned family event alert both adults. | **Decided** 2026-12-23 by Claude for the owner (Phase 1 rule), #79 |
| D-42 | Reminders (#79): what counts as one alert? | Each date of a repeating event counts as its own event and alerts once. A cancelled or deleted date never alerts. A date moved before its alert uses the new time; after an alert there is no second one. Imported events count, unless their feed was last refreshed more than 7 days ago. | **Decided** 2026-12-23 by Claude for the owner (Phase 1 rule), #79 |
| D-43 | Reminders (#79): wording | The event and the time, nothing else. No guilt wording and no nagging; the copy tests reject both. | **Decided** 2026-12-23 by Claude for the owner (Phase 1 rule), #79 |
