# Farmers Direct Hay Delivery Request

A small Next.js app where a customer requests hay delivery and sees their delivery fee, or why their order does not qualify yet. Requests are saved in Supabase.

> Status: complete for the assessment brief. A customer can send a request; it is validated on the server and saved in Supabase. What was verified, and how, is in [docs/progress.md](docs/progress.md).

## Requirements

- Node.js 24 (LTS). With nvm: `nvm install 24`, then `nvm use 24`
- npm

No Docker or PostgreSQL server is needed. The tests run without a Supabase project. Sending a request needs one: see "Environment variables" and "Database migrations".

## Run it locally

```bash
npm ci
cp .env.example .env.local   # then fill in your Supabase URL and publishable key
npm run dev
```

Open http://localhost:3000. Without `.env.local` the page and the live estimate still work; sending a request shows "We could not send your request. Nothing was saved."

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate route types, then `tsc --noEmit` |
| `npm test` | Unit tests |
| `npm run test:database` | Database tests on a local, in-memory PostgreSQL (PGlite) |
| `npm run test:integration` | Reserved for automated tests against a hosted Supabase project. None exist, so it reports "No test files found". Hosted behaviour was checked with one-off scripts instead; see [docs/progress.md](docs/progress.md). |

## How a request is handled

1. The browser shows a live estimate from the delivery rules. This is a convenience only.
2. On send, the form posts to a Server Action ([app/actions.ts](app/actions.ts)). The server validates all five fields again and refuses anything else, including extra fields.
3. Invalid requests are never saved. The customer sees a message under each field.
4. A valid request is inserted with the publishable key: five columns, and the row is not read back.
5. The database calculates the outcome, zone, fee and minimums itself, with a trigger, and checks them with constraints.
6. The customer sees the fee, how many more bales are needed, or the call-for-a-quote message. A saved request is never described as a confirmed delivery.

## Database

The schema lives in two migrations in [supabase/migrations](supabase/migrations), applied in filename order:

1. `20261202140000_create_delivery_requests.sql` creates `public.delivery_requests`, its constraints, and a `BEFORE INSERT` trigger that calculates the delivery outcome.
2. `20261202150000_secure_delivery_requests_access.sql` adds the grants and row level security policies.

### Who can do what

| Caller | Insert a request | Read requests | Update or delete |
|---|---|---|---|
| Anonymous customer | Yes | No | No |
| Signed-in user who is not staff | Yes | No rows | No |
| Signed-in staff | Yes | Yes | No |

- A caller can write only five columns: name, phone, ZIP code, bale type and bale count. The outcome, zone, fee, minimum, additional bales, id and timestamp are calculated in the database and cannot be supplied.
- Staff are users whose JWT carries `app_metadata.role = "staff"`. `app_metadata` can be set only with the project's secret key. `user_metadata`, which a user can edit, is never consulted.
- The application does not use the secret (`service_role`) key. That key bypasses row level security and must never reach a browser.

### Database tests

```bash
npm run test:database
```

This starts an in-memory PostgreSQL (the `@electric-sql/pglite` package, version 0.6.1, which is PostgreSQL 19 compiled to WebAssembly), applies the real migration files, and runs:

- the SQL smoke test in [supabase/tests](supabase/tests/delivery_requests_smoke_test.sql);
- one test per access scenario for anonymous, signed-in and staff callers;
- a comparison of the SQL trigger with the TypeScript rules engine over 396 inputs;
- 30 deliberately broken migrations, each of which the smoke test must catch.

**What these tests do not show.** They run SQL as a given role with simulated JWT claims. They do not involve Supabase Auth, API keys or PostgREST, and PGlite's PostgreSQL version differs from a hosted project's. Behaviour on the hosted project was verified separately; see "Stage 9 verification" in [docs/progress.md](docs/progress.md).

## Environment variables

Required to send a request. `.env.example` lists them with placeholder values:

| Variable | Purpose |
|---|---|
| `SUPABASE_URL` | Your Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Your Supabase publishable key |

Both are read on the server only. Neither has a `NEXT_PUBLIC_` prefix, so neither is sent to the browser.

## Database migrations

The SQL files in [supabase/migrations](supabase/migrations) are applied to the hosted Supabase project by the Supabase CLI (version 3.5.0, pinned in `package.json`), run from GitHub Actions: [.github/workflows/supabase-migrations.yml](.github/workflows/supabase-migrations.yml).

- A push that changes a migration runs a dry run only. It changes nothing.
- Migrations are applied only when a tag named `db-apply/...` is pushed.
- The workflow needs one repository secret, `SUPABASE_DB_PASSWORD`. It is not stored in this repository.

The CLI runs in GitHub Actions because the development network blocks outbound PostgreSQL connections.

## Documentation

- [docs/requirements.md](docs/requirements.md) - what the app must do
- [docs/decision-log.md](docs/decision-log.md) - decisions and their reasons
- [docs/progress.md](docs/progress.md) - what is done, what was verified and how
