# Farmers Direct Hay Delivery Request

A small Next.js app where a customer requests hay delivery and sees their delivery fee, or why their order does not qualify yet. Requests are saved in Supabase.

> Status: the delivery rules, input validation, the customer page with its live delivery estimate, and the database migrations are built and tested. The migrations are applied to a hosted Supabase project and verified there. The app is not connected to Supabase yet, so the send button is disabled. See [docs/progress.md](docs/progress.md).

## Requirements

- Node.js 24 (LTS). With nvm: `nvm install 24`, then `nvm use 24`
- npm

No Docker, PostgreSQL server or Supabase project is needed to run the page or any of the tests below.

## Run it locally

```bash
npm ci
npm run dev
```

Open http://localhost:3000.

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
| `npm run test:integration` | Reserved for tests against a hosted Supabase project. None exist yet, so it reports "No test files found". |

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

Not read by the app yet. They will be required once the app is connected to Supabase. `.env.example` lists them with placeholder values:

| Variable | Purpose |
|---|---|
| `SUPABASE_URL` | Your Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Your Supabase publishable key |

Both Supabase variables will be read on the server only.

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
