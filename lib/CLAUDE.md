# lib/ — Data layer

**Prisma 7 + PostgreSQL.** `lib/db.ts` exports the shared `prisma` client singleton.

## Prisma 7 specifics

- **Config**: `prisma.config.ts` (root) — datasource URL and seed command live here, not in `schema.prisma`.
- **Generated client**: `generated/prisma/client.ts` — import as `@/generated/prisma/client`. Regenerate after every schema change.
- **Driver adapter**: `PrismaClient` requires `PrismaPg` adapter — see `lib/db.ts`. Never call `new PrismaClient()` without an adapter.
- **After schema changes**: `npm run db:push && npm run db:generate`, then **restart the dev server** (Next.js does not hot-reload `generated/`).

## Rules

1. **Reads and writes** go through Server Actions in `lib/actions.ts` only. No component or hook touches `prisma` directly.
2. **`lib/db.ts`** must not have `"use client"` — imported by Server Actions.
3. **`auth-context.tsx`, `ColorThemeProvider.tsx`, `ThemeProvider.tsx`** must have `"use client"`.
4. **New model sequence**: define type in `lib/types.ts` → add Prisma model in `prisma/schema.prisma` → `npm run db:push && npm run db:generate` → add Server Actions to `lib/actions.ts` → wire UI last.
5. **Passwords** use salted scrypt via `lib/password.ts` (`hashPassword` / `verifyPassword`) — Node.js `crypto`, no bcrypt dependency. Legacy unsalted SHA-256 hashes still verify and are re-hashed on the next successful login.
6. **Auth** is handled by Auth.js v5 (`next-auth@^5.0.0-beta.31`). Config lives in `auth.ts` (root). Route handler at `app/api/auth/[...nextauth]/route.ts`. Route protection in `proxy.ts` (Next.js v16 — NOT `middleware.ts`).
7. **`useAuth()`** in `lib/auth-context.tsx` wraps Auth.js `useSession()` / `signIn()` / `signOut()`. The hook interface is unchanged — no component rewrites needed when updating auth internals.
8. **User status flow**: new users default to `status: "pending"`. Only `status: "approved"` users can log in. Admins approve/reject via `approveUser(id)` / `rejectUser(id)` Server Actions.
9. **Export for AI** (`exportDataForAI`) reads only the signed-in user's data and validates the range server-side: `YYYY-MM-DD` dates, from ≤ to, at most `EXPORT_MAX_DAYS` (365). The Markdown must never contain name, username, email or IDs. It leaves the app as soon as the user pastes it. When a new tracked data type is added, decide whether it belongs in `EXPORT_SECTIONS`.
10. **Calendar dates** are `YYYY-MM-DD` strings in the user's local timezone (`toLocalISODate`). They compare correctly as strings, so range queries use `{ gte, lte }`. On the server, parse them as UTC (`T00:00:00Z`) so the server's timezone can't shift the day.

11. **Workout plans** — targets live on `PlanExercise.prescription`. Array order is the training order. Superset partners share a `supersetGroup` and must be next to each other; `regroup()` in `PlanBuilder` renumbers groups after every change.
12. **Logged prescriptions are copies.** Logging from a plan stores a `LoggedPrescription` on the entry, so never look up the current plan to explain past workouts.
13. **Timed exercises** set `seconds` on each set (with `reps: 0`). Use `formatSet` / `formatTarget` to show them, and never rank seconds against reps.
14. **Workout reports** count today's entries only when `completed`, because logging from a plan fills in sets before they're done. Past days always count in full. Gym time counts every finished timer, done or not.
15. **Prisma CLI connection**: `prisma.config.ts` strips `-pooler` from Neon URLs, since migrations need a direct connection. `lib/db.ts` keeps the pooled URL.

## DB scripts

```bash
npm run db:generate   # regenerate Prisma client after schema changes (then restart dev server)
npm run db:push       # push schema changes to DB without a migration file — use for dev
npm run db:migrate    # create and apply a named migration — use before production deploys
npm run db:seed       # wipe and re-seed with demo data
npm run db:studio     # open Prisma Studio in browser
```
