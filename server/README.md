# MITdle server

Node 22 + Hono API that also serves the built client. Spec: `MITdle-SERVER-PLAN.md` (§ numbers below refer to it).

## Run it

```sh
# Whole stack in Docker: app http://localhost:8080, Mailpit http://localhost:8025
docker compose --profile dev up --build

# Or locally against your own Postgres
export DATABASE_URL=postgres://mitdle:mitdle@localhost:5432/mitdle
npm run db:migrate
npm run dev:server                          # API + built client on :8080
VITE_API_URL=/ VITE_BASE=/ npm run dev      # Vite on :5173, proxies /api and /og to :8080
```

Production runs on Hyades: see [`DEPLOY.md`](../DEPLOY.md).

No `.env` is needed for local dev: with `APP_URL=http://localhost…`, missing secrets fall back to fixed dev values. Any other `APP_URL` requires real secrets (`npm run secrets`).

## Static mode still works

`VITE_API_URL` unset (the GitHub Pages build) means the client never calls the API: HashRouter + localStorage, exactly as before. `/unlimited/` is always client-only. `src/api/config.ts` exports `apiEnabled`; gate every server-mode feature on it.

## Layout and ownership (§13)

| Path | What | Owner |
|---|---|---|
| `src/index.ts`, `app.ts`, `spa.ts`, `env.ts`, `context.ts` | Boot, wiring, SPA fallback, env | lead |
| `src/types.ts` | **API contract** (request/response types + constants) | lead (change with sign-off) |
| `src/db/schema.ts`, `drizzle/` | **DB contract** | lead (new migrations only) |
| `src/lib/` | errors, CSRF, rate limits, cursors, views, jobs | lead (add helpers freely) |
| `src/auth/`, `routes/auth.ts`, account parts of `routes/user.ts` | Auth & accounts | A |
| `routes/home.ts, rolls.ts, stats.ts, leaderboard.ts`, `game/` | Rolls & leaderboards | B |
| `routes/friends.ts, feed.ts, activity.ts, notifications.ts, push.ts`, search in `routes/users.ts` | Social | C |
| `src/badges/`, `src/achievements/`, profiles in `routes/users.ts`, badge/achievement parts of `routes/user.ts` | Profiles & achievements | D |
| `routes/og.ts`, `routes/meta.ts` | OG images, per-route meta | lead (S8) |

Every route module is a `Hono<AppEnv>` mounted at `/api` (except `og.ts` at `/og` and `authPages` at `/`). Each file's header lists its endpoints and the types they use. `src/api/endpoints.ts` already calls all of them, so client pages can be built against the types before the server side lands.

## Conventions

- **Errors:** throw `HttpError` (or `badRequest()`, `notFound()`, …) from `lib/errors.ts`. Bodies are always `{ error: { code, message } }` plus extras (e.g. `roll` on `already_rolled`).
- **Input:** `readJson(c, zodSchema)` / `readQuery(c, zodSchema)`.
- **Auth:** `loadSession` runs on every `/api` request and sets `c.var.user` / `c.var.session`. Protect routes with `requireUser`; get the user with `currentUser(c)`.
- **DB:** use `c.var.db` (injected, so tests can pass their own). `Tx` type for transactions.
- **Views:** build `UserRef` / `RollView` with `lib/views.ts` so they look the same everywhere.
- **Days:** `game/day.ts` (`dayKey()`, `msUntilNextDay()`) is bound to `DAILY_RESET_TZ`; never use `new Date().toISOString().slice(0, 10)`.
- **Class data:** `gameData()` from `game/classes.ts` (`byId`, `meta`, `dataVersion`, `lowestEpClassId`).
- **Jobs:** `enqueue(JOBS.x, payload)` from `lib/jobs.ts`; handlers live in `worker.ts`'s `handlers` map.
- **Rate limits:** `hit(key, limit, windowMs)` or the `rateLimit()` middleware with `RATE_LIMITS`.
- **CSRF:** writes must send `Content-Type: application/json` and a same-origin `Origin`. `apiFetch` does this.
- **Notifications:** insert them with `notify()` / `createNotification()` from `lib/notify.ts` so a `notify.push` job is queued (inside a transaction, call the returned `flush()` after commit). Hearts use `notifyHeart()`, which collapses per roll per hour. Tests swap the queue with `setPushEnqueuer()`.
- **Push:** `lib/push.ts` `sendNotificationPush()` runs in the worker; no VAPID keys means no-op. Generate keys with `npx web-push generate-vapid-keys` and set `VAPID_PUBLIC_KEY`/`VAPID_PRIVATE_KEY`. The client side is `src/api/push.ts` and `<PushToggle pushEnabled={me.pushEnabled} />` for Settings; call `unsubscribePush()` before signing out.
- **Schema changes:** edit `db/schema.ts`, run `npm run db:generate`, commit the new migration. Never edit an applied migration. CI fails if they drift.

## Tests

```sh
npm test                                                    # DB suites skip without Postgres
TEST_DATABASE_URL=postgres://mitdle:mitdle@localhost:5432/mitdle_test npm test
```

`server/test/db.ts` gives each test file its own migrated database (`testDb()`); `server/test/fixtures.ts` has `makeUser` / `makeRoll`. Use `createApp({ db: t.db, distDir })` and `app.request()` for route tests. `server/test/auth.test.ts` has a cookie-jar client (sign up a user end to end with `signUp()`); `captureMail()` from `lib/mailer.ts` swaps SMTP for an in-memory outbox. CI (`.github/workflows/server.yml`) runs typecheck, all tests against Postgres 17, both builds, a migration-drift check, and `docker compose build` + a health check.
