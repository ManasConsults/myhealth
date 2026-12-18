# MyHealth

Full-stack health tracking app — Next.js 16, Tailwind CSS v4, Shadcn UI v4, Prisma 7, PostgreSQL.

## Features

- **Nutrition** — food log per meal with USDA food search, water tracking, nutrition plans, weekly/monthly/yearly reports against macro targets.
- **Workout log** — exercise log with sets, copy a previous day, log from a workout plan, per-exercise timers (gym time is the sum of exercise times), mark exercises done (also from the edit dialog via **Save & mark done**). The day runs in plan order: exercises in progress stay on top, finished ones move to the end. Each exercise shows its target and what was lifted last time.
- **Workout plans** — per exercise: sets, a rep or seconds range (optionally per side), rest, instructions, notes per set, alternatives and supersets; plus guidance for each day and the whole plan. Exercises run in the order they're added; **Move up / Move down** inside an exercise changes it. Logging from a plan keeps a copy of its targets, so later plan edits don't change history.
- **Workout reports** — exercise progression (best set ever, last session, whether to add weight, trend of the last 10 sessions), then totals per week (7 days), month (4 full weeks) or year (12 calendar months) compared with the same number of days before, personal bests, volume and gym time. Today's exercises count once they're marked done.
- **Targets** — guided mode calculates calorie/macro targets from body metrics (TDEE formula set by admins); expert mode lets users set their own.
- **Export for AI** — Profile page. Exports a date range (7/30/90 days, All = last 365 days, or custom) of workouts, nutrition, water, plans and profile/targets as Markdown, by copying it or downloading a `.md`, for pasting into any AI chat. Never includes name, username, email or internal IDs. Food items are listed for ranges up to 90 days; longer ranges show daily totals only.
- **Links to tabs** — Workout, Nutrition and Admin keep the open tab in the address (`/dashboard/workout?tab=reports`), so a refresh or bookmark reopens it.
- **Feedback** — users submit suggestions/bugs from the sidebar; admins triage them in Admin → Feedback.
- **Admin** — user approval and roles, exercise library, global settings, feedback.

## Local development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

> **Node v25**: npm `.bin/` shims are broken. All scripts use `node node_modules/...` directly — don't change this.

If colours or styles look out of date after pulling changes, the dev server is serving a cached stylesheet: stop it, run `rm -rf .next/dev` and start it again.

## Environment variables

Create a `.env` file at the root:

```
DATABASE_URL=postgresql://...
AUTH_SECRET=...
AUTH_GITHUB_ID=...          # GitHub sign-in
AUTH_GITHUB_SECRET=...
AUTH_GOOGLE_ID=...          # optional — the Google button only shows when both are set
AUTH_GOOGLE_SECRET=...
USDA_API_KEY=...            # food search (USDA FoodData Central)
```

`prisma.config.ts` loads `.env` via `dotenv/config`. `DATABASE_URL` must be set before running any `db:*` script. With a Neon pooled URL (`-pooler` in the host), `prisma.config.ts` switches Prisma CLI commands to the direct connection, because migrations take a lock the pooler can leave held. The app itself keeps using the pooled URL.

## Database scripts

```bash
npm run db:generate   # regenerate Prisma client after schema changes (restart dev server after)
npm run db:push       # push schema to DB without a migration — dev only
npm run db:migrate    # create and apply a named migration — required before non-prod / prod deploys
npm run db:seed       # wipe and re-seed with demo data
npm run db:studio     # open Prisma Studio in browser
```

## Deploying to non-prod

Run these steps in order before pushing to a non-prod environment:

### 1. Create a migration

If you changed `prisma/schema.prisma`, create a named migration first:

```bash
npm run db:migrate
# enter a descriptive name when prompted, e.g. "add_exercise_library"
```

This writes a SQL file to `prisma/migrations/` — commit it alongside the schema change.

### 2. Apply the migration to the target database

Point `DATABASE_URL` at the non-prod database, then:

```bash
DATABASE_URL=postgresql://<non-prod-url> node node_modules/prisma/build/index.js migrate deploy
```

`migrate deploy` applies all pending migrations without prompting — safe to run in CI.

### 3. Regenerate the Prisma client

```bash
npm run db:generate
```

### 4. Build and verify

```bash
npm run typecheck
npm run build
```

Fix any type errors before deploying.

### 5. Deploy

Push to your non-prod branch / trigger the deployment pipeline.

## Schema change workflow

Always follow this sequence:

1. Update types in `lib/types.ts`
2. Update `prisma/schema.prisma`
3. `npm run db:push && npm run db:generate` (dev only — no migration file)
4. Restart the dev server (Next.js does not hot-reload `generated/`)
5. Add Server Actions in `lib/actions.ts`
6. Wire up the UI last

Before merging / deploying, replace step 3 with `npm run db:migrate` to create a proper migration file.

## Auth demo users

Created by `npm run db:seed`. Sign in with the email address.

| Email           | Username | Password  | Role  |
|-----------------|----------|-----------|-------|
| member@demo.com | member   | member123 | user  |
| admin@demo.com  | admin    | admin123  | admin |

New registrations default to `pending` status and must be approved by an admin before they can log in.

## Testing

End-to-end tests use Playwright (`e2e/`). They sign in as the seeded demo users, so the target database must be seeded first.

```bash
npm run test:e2e                          # starts `next dev` on :3000 if it isn't running
npm run test:e2e -- export-for-ai.spec.ts # a single spec
npm run test:e2e:ui                       # interactive UI mode
```

Every run also deletes what the demo member logged **today**, and leaves a few "E2E Test…" exercises in the library. Tests share that one account, so don't run two suites against the same database at once.

`npm run db:seed` **wipes** the database. To test against a database you want to keep, seed a separate one and point `DATABASE_URL` at it.

Set `BASE_URL` to run the suite against a deployed URL instead of a local dev server.

## CI/CD

GitHub Actions, deploying to Vercel:

| Workflow | Trigger | Steps |
|---|---|---|
| `.github/workflows/preview.yml` | Pull request into `main` | typecheck → lint → migrate preview DB → Vercel preview deploy → seed preview DB → Playwright e2e against the preview URL |
| `.github/workflows/production.yml` | Push to `main` | typecheck → lint → migrate production DB → Vercel production deploy |

Required repository secrets: `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`, `DATABASE_URL_PREVIEW`, `DATABASE_URL_PRODUCTION`, and `VERCEL_AUTOMATION_BYPASS_SECRET`.

- **`DATABASE_URL_PREVIEW`** — a database used only for previews. Every pull request wipes and reseeds it, and the workflow passes it to the preview site, so the site and the tests share it. Never point it at production.
- **Neon integration in Vercel** — keep its Preview branching turned off. It creates a separate database branch per deployment, which isn't the one the workflow migrates and seeds.
- **Region** — `vercel.json` runs the server functions in Sydney (`syd1`).
- **`VERCEL_AUTOMATION_BYPASS_SECRET`** — generate it in Vercel → Project Settings → Deployment Protection → *Protection Bypass for Automation*. Preview deployments are behind Vercel's login; without this secret every e2e test lands on the Vercel login page and fails.
- **e2e runner is pinned to `ubuntu-24.04`** because Playwright 1.60 can't install Chromium on `ubuntu-latest` (26.04). Unpin after upgrading to a Playwright release that supports it.

