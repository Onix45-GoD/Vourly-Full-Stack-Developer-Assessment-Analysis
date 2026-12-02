# Farmers Direct Hay Delivery Request

A small Next.js app where a customer requests hay delivery and sees their delivery fee, or why their order does not qualify yet. Requests are saved in Supabase.

> Status: the delivery rules, input validation and the customer page with its live delivery estimate are built. Saving requests to Supabase is not implemented yet, so the send button is disabled. See [docs/progress.md](docs/progress.md).

## Requirements

- Node.js 24 (LTS). With nvm: `nvm install 24`, then `nvm use 24`
- npm
- A free Supabase project (needed once the database stage is complete)

## Run it locally

```bash
npm install
cp .env.example .env.local   # then fill in your own Supabase values
npm run dev
```

Open http://localhost:3000.

## Environment variables

| Variable | Purpose |
|---|---|
| `SUPABASE_URL` | Your Supabase project URL |
| `SUPABASE_PUBLISHABLE_KEY` | Your Supabase publishable key |
| `TEST_STAFF_EMAIL`, `TEST_STAFF_PASSWORD` | Staff test user, integration tests only |
| `TEST_NONSTAFF_EMAIL`, `TEST_NONSTAFF_PASSWORD` | Non-staff test user, integration tests only |

Both Supabase variables are read on the server only. The app does not use a secret or service-role key.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | Generate route types, then `tsc --noEmit` |
| `npm test` | Unit tests; no Supabase credentials needed |
| `npm run test:integration` | Security checks against your hosted Supabase project |

## Documentation

- [docs/requirements.md](docs/requirements.md) - what the app must do
- [docs/decision-log.md](docs/decision-log.md) - decisions and their reasons
- [docs/progress.md](docs/progress.md) - what is done and what is left
