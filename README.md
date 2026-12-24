# Family Calendar

## Overview

A private family calendar web app. Two adults each keep a personal calendar, choose which events the other can see, and share a family calendar for household events and the children's activities.

- Every event is **Private** (only its creator sees it), **Shared** (the other adult sees it) or **Family** (on the family calendar for both adults, and either can edit it).
- Children are profiles without logins.
- Invites are copyable links. The app sends no invite email.
- Times are stored in UTC and shown in the viewer's local time zone. All-day events never shift a day.

**Status:** Phase 1 is complete and deployed to production (task T20, done by the owner). Phase 2 is in planning. Built by [G.O.A.T. AI](https://github.com/Alseals1/goat-ai) agents from this repo's issues.

- What we are building: [docs/prd.md](docs/prd.md)
- How: [docs/plan.md](docs/plan.md)
- Work order: [docs/tasks.md](docs/tasks.md)
- Look and feel: [DESIGN.md](DESIGN.md)
- Rules for agents: [CLAUDE.md](CLAUDE.md)

### Set up a wall display

A tablet on the kitchen wall can show today and the next 7 days without anyone logging in on it. It shows **Family events only**, never Private or Shared ones, and nothing can be added or changed from it.

1. In the app, open **Settings**, find **Wall display**, name the display ("Kitchen") and choose **Create display link**. Copy the link now: the app shows it only once.
2. On an Amazon Fire HD 10, install Fully Kiosk Browser and set the link as its start URL.
3. In Fully Kiosk Browser, turn on kiosk mode and keep the screen on. With the PLUS version you can also wake the screen on motion and turn it off at night on a schedule.
4. For the dark palette, set the tablet itself to dark mode. The display follows the device.

Any browser in kiosk mode works too, for example Chromium with `--kiosk` on a Raspberry Pi, or an old iPad with Guided Access. Keep the tablet's date and time on automatic: a clock that is days off loads nothing.

**The link is a key.** Anyone who has it can see your Family events around today, and it can appear in the browser history and in the host's request logs. If a device is lost, choose **Revoke** next to its name in Settings; the display stops within 5 minutes once it is online. A tablet that is offline keeps showing its last events until then. A family can have 3 links at a time.

## Tech stack

| Area | What we use |
| --- | --- |
| App | Next.js 16 (App Router), React, TypeScript (strict) |
| UI | Tailwind CSS v4, shadcn/ui (Radix), Lucide icons, sonner toasts |
| Forms and dates | zod, react-hook-form, date-fns, @date-fns/tz |
| Backend | Supabase: Postgres, Auth, Storage, Row Level Security, through `@supabase/ssr` |
| Tests | Vitest and React Testing Library, pgTAP, Playwright with `@axe-core/playwright` |
| CI | GitHub Actions (`.github/workflows/ci.yml`) |
| Package manager | npm |
| Hosting (production) | Vercel Hobby and Supabase Free |

## Installation

You need:

- **Node 24.** `nvm use` reads `.nvmrc`.
- **Docker**, running. The local Supabase stack runs in containers.
- **Supabase CLI 2.75 or newer.** Install it with `brew install supabase/tap/supabase`, then check that `supabase --version` prints 2.75 or higher. The commands in this README call `supabase` directly.

```sh
git clone <repository-url> family-calendar
cd family-calendar
nvm use
npm ci                            # installs from the committed lock file, like CI
npx playwright install chromium   # once, for the end-to-end tests
```

Then set up the [environment variables](#environment-variables) and the [local Supabase stack](#supabase-setup).

## Environment variables

Copy the example file, then fill it in:

```sh
cp .env.example .env.local
```

| Variable | Value |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Locally: `API_URL` from `supabase status -o env`. In production: the Supabase project URL. |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Locally: `ANON_KEY` from `supabase status -o env`. In production: the project's anon (public) key. |
| `NEXT_PUBLIC_SITE_URL` | The app's public address: `http://localhost:3000` locally, the production URL on Vercel. Invite links use the address in the browser, and the links in auth emails use the Site URL setting in Supabase, so keep it in step with that setting. The server reads it to decide whether the two test-only origins below apply (only on `localhost` or `127.0.0.1`), and to name the site to the push services when it sends reminders. |
| `CALENDAR_FEED_TEST_ORIGIN` | Test only. Leave it empty. Playwright sets it for its local calendar feed server (T23), so that one origin gets past the calendar link address and port checks. Ignored unless `NEXT_PUBLIC_SITE_URL` is local; never set it on Vercel. |
| `PUSH_PUBLIC_KEY`, `PUSH_PRIVATE_KEY` | The key pair that signs reminder pushes (T24). Print a pair with `npm run push:keys`, which writes no file. Leave both empty to run the app without reminders. The private key is a secret. Keep the pair: with new keys, every device has to turn reminders on again. |
| `PUSH_TEST_ORIGIN` | Test only. Leave it empty. Lets a fake push service on that one local origin receive pushes. Ignored unless `NEXT_PUBLIC_SITE_URL` is local; never set it on Vercel. |

- `.env.local` is ignored by git. Never commit it.
- The app never uses the Supabase service-role key. It does not go in the repo, in `.env.local` or in Vercel.
- Resend SMTP credentials (production auth emails) live only in the hosted Supabase dashboard.

## Supabase setup

The app only ever talks to a local Supabase stack with made-up data while you develop and test. Never point it at a hosted project.

1. Start Docker.
2. Start the stack: `supabase start`. The first start downloads the images and applies every migration. If the stack is already running, the command just says so.
3. Copy `API_URL` and `ANON_KEY` from `supabase status -o env` into `.env.local` as `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

There is one local stack, shared by every checkout and worktree on the machine (project id `family-calendar`). Do not change its ports or project id, and do not stop it while another checkout is using it.

| Service | URL |
| --- | --- |
| API | http://127.0.0.1:54321 |
| Studio | http://127.0.0.1:54323 |
| Mailpit (auth emails) | http://127.0.0.1:54324 |

Auth emails (the confirmation link after you register, the password reset link) never leave your machine. Open Mailpit to read them. The email templates are in `supabase/templates/`.

`npm run test:db` and `npm run test:integration` need the stack running. The integration tests read the URL and key from the environment, or from `supabase status` when those are not set.

If `npm run db:types` or `npm run test:db` reports `invalid keys` in `config.toml`, an older Supabase CLI is ahead of Homebrew's on your `PATH` (for example one in a parent folder's `node_modules/.bin`, which npm scripts and `npx` also pick up). Check with `npm exec -- supabase --version`, and remove the older copy.

## Database migrations

Every database change is a migration file in `supabase/migrations/`, never a manual edit. Do not edit a migration once it is merged: add a new one.

```sh
supabase migration new <name>   # create an empty, timestamped migration
supabase migration up           # apply pending migrations to the running local database
supabase db reset               # rebuild the local database from all migrations and supabase/seed.sql
npm run db:types                    # regenerate src/types/database.ts after a schema change
```

- `supabase db reset` wipes the local database. On a machine where other checkouts or agents share the stack, it wipes their test data too, so use `migration up` unless you need a clean slate.
- Every table has Row Level Security on, with a policy for each way the app reads or writes it. Every database change adds pgTAP tests in `supabase/tests/`, including a test that proves who cannot read or write.
- `supabase/seed.sql` is local sample data only. It is never used in production.
- Applying migrations to the production database is described under [Deployment](#deployment).

## Local development

```sh
npm run dev         # http://localhost:3000
npm run build       # production build
npm start           # serve the production build
npm run lint        # ESLint
npm run typecheck   # tsc --noEmit (generates Next's route types first)
```

A first run, with the stack started and `.env.local` filled in:

1. Open http://localhost:3000/register and create an account with a made-up address such as `ana@example.test`.
2. Open the confirmation email in Mailpit (http://127.0.0.1:54324) and follow its link.
3. Create a family, then copy the invite link from the Family page (`/family`).
4. Open the invite link in a second browser profile, register a second made-up account, and join as the second adult.

### Try reminders locally

Sending is off on the local stack, and the tests never switch it on. To see a real alert on your own machine:

1. Put the two lines from `npm run push:keys` in `.env.local`, then start the app with `npm run dev`.
2. In Settings, choose "Before each event" and turn reminders on for the device. The browser gets its push address from its maker's push service, so this step needs the internet.
3. In Studio's SQL editor, let the database reach the app from inside Docker:

   ```sql
   update private.reminder_config set app_url = 'http://host.docker.internal:3000';
   ```

4. Create an event that starts just inside the time you chose. The alert comes within 5 minutes.
5. Set `app_url` back to `null` when you are done, because other checkouts may share the stack.

## Testing

| Command | What it does |
| --- | --- |
| `npm test` | Vitest unit and component tests |
| `npm run test:watch` | Vitest in watch mode, while you work |
| `npm run test:db` | pgTAP database tests (`supabase test db`). Needs the local stack running |
| `npm run test:integration` | supabase-js integration tests against the local stack. Needs it running |
| `npm run test:e2e` | Playwright at 1280×800 (desktop) and 390×844 (phone). Needs the local stack running |
| `npm run test:acceptance` | The PRD §8 acceptance criteria 1–16 (tests tagged `@ac-<n>`), desktop and phone |

- The end-to-end tests start their own server on port 3100. Set `E2E_PORT` to use another port.
- `DESIGN_SCREENSHOTS=1 npm run test:e2e` is an opt-in run that writes design screenshots.
- Test data is always made up (`@example.test` addresses). Never use real people or real keys.
- Write the failing tests first and commit them on their own. Every user-facing change adds or extends a Playwright spec in `e2e/`.
- Before a pull request, `npm run lint`, `npm run typecheck`, `npm test`, `npm run test:db`, `npm run test:integration` and `npm run test:e2e` must all pass. CI (`.github/workflows/ci.yml`) runs them on every pull request into `dev`.

## Deployment

**Done by a person (the owner), as task T20. Agents never run these steps, or any command against a hosted project.** Everything below uses the owner's own accounts and machine. Do not put a secret in the repo, a pull request or a comment.

1. **Create a Supabase project** on the **Free** plan in the Supabase dashboard. Note the project URL and the anon (public) key. Never copy the service-role key anywhere.
2. **Apply the migrations** from your own machine, with the project ref from the dashboard:

   ```sh
   supabase link --project-ref <project-ref>
   supabase db push
   ```

   This also creates the private `avatars` storage bucket, which a migration defines. Do not seed production: `supabase/seed.sql` is local sample data.
3. **Set the auth options** in the Supabase dashboard (the local `supabase/config.toml` only configures the local stack):
   - Site URL: the production URL, `https://<your-domain>`.
   - Redirect URLs: add `https://<your-domain>/auth/confirm`.
   - Keep email confirmation on, as it is locally.
   - Email templates: paste `supabase/templates/confirmation.html` into "Confirm signup" and `supabase/templates/recovery.html` into "Reset password". The app's `/auth/confirm` route needs the `token_hash` links that these templates build from the Site URL.
4. **Set up custom SMTP with Resend** for auth emails. Create a Resend account on the free plan, verify a sending domain (or use Resend's test sender for a first try), then enter Resend's SMTP host, port, user name and an API key as the password under Authentication → SMTP in Supabase. These credentials stay in the Supabase dashboard only: not in the repo, `.env.local` or Vercel.
5. **Deploy on Vercel Hobby.** Import the GitHub repo (framework Next.js, Node.js 24, production branch `main`; a person promotes `main` from `dev`). Set `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` and `NEXT_PUBLIC_SITE_URL` for the Production environment, using the values from steps 1 and 3. Deploy.
6. **Smoke test** in production with two test accounts:
   1. Register, and confirm by email.
   2. Create a family, and join it as the second adult with the invite link.
   3. Create a private event, and check that the other adult cannot see it.
   4. Create a family event, and check that both adults can.

### Turn on reminders in production

Reminders (T24) stay off until a person does these steps, in this order, once the release with reminders is on `main`.

1. **Apply the migrations** as in step 2 above. If `pg_cron` or `pg_net` is refused, enable it in the Supabase dashboard under Database → Extensions, then apply again.
2. **Make the push keys.** Run `npm run push:keys` on your own machine, and add both values in Vercel for the Production environment as `PUSH_PUBLIC_KEY` and `PUSH_PRIVATE_KEY`. Redeploy. The private key is a secret. Keep the pair: with new keys, every device has to turn reminders on again.
3. **Switch sending on.** Do this last. In the Supabase SQL editor, with your own address and no slash at the end:

   ```sql
   update private.reminder_config set app_url = 'https://<your-domain>';
   ```

   To switch sending off again, set `app_url` to `null`.
4. **Check on a real iPhone.** Add the app to the Home Screen, open it from there, sign in, and turn reminders on in Settings. Then check one event alert, one morning digest, that the lock screen shows no title for a private event, and that after you sign out no new alert arrives.

**Free-tier notes**

- A Supabase Free project can pause after about 7 days with no activity, so regular use keeps it awake. A paused project sends no reminders. Visiting the app does not wake a paused project: API requests fail until you restore it from the Supabase dashboard ("Restore project"). There are no backups you can restore yourself on the Free plan.
- Vercel Hobby is for personal, non-commercial use.
