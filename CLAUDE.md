# Farmers Direct Hay Delivery Request

A small Next.js (App Router) + TypeScript app. A customer requests hay delivery and sees the delivery fee, or why the order does not qualify yet. Every valid request is saved in Supabase.

@AGENTS.md

## Commands

- `npm run dev` - start the dev server
- `npm run lint` / `npm run typecheck` / `npm run build`
- `npm test` - unit tests; must pass with no Supabase credentials
- `npm run test:database` - the real migrations and SQL smoke test on PGlite (local PostgreSQL in WebAssembly); no Docker, server or credentials
- `npm run test:integration` - reserved for hosted checks; no tests exist. Do not add tests that insert into the hosted table: rows cannot be deleted through the API

## Layout

- `app/` - page and Server Action
- `components/` - form and result UI
- `lib/delivery/` - ZIP distances, delivery rules, customer messages
- `lib/validation/` - server-side input validation
- `lib/delivery-requests/` - submission logic (`submit.ts`), the one insert (`store.ts`), shared types and messages
- `lib/supabase/` - server-only Supabase client
- `supabase/migrations/` - table, trigger, grants and RLS policies
- `supabase/tests/` - SQL smoke test; run by `npm run test:database`, and by hand in the Supabase SQL Editor
- `tests/unit/` - unit tests
- `tests/database/` - database tests on PGlite; `support/` holds the test-only roles and `auth.jwt()` stand-in
- `docs/` - requirements, decision log, progress

## Rules

- Never disable Row Level Security or loosen a grant to make something work. Stop and explain the problem instead.
- The public role may only INSERT the five customer columns. Never add `.select()` or `RETURNING` after an insert: the public cannot read rows.
- The `BEFORE INSERT` trigger is the security boundary. It derives every calculated column, whatever the caller sent.
- The delivery rules exist in `lib/delivery/rules.ts` and in the SQL trigger and constraints. Change them together and run `npm run test:database`, which compares the two.
- Never edit a committed migration. Add a new one with a later timestamp.
- Staff are identified by `app_metadata.role = "staff"` in the JWT. Never use `user_metadata` for authorisation.
- Never use the secret or `service_role` key in the app, and never as a way round a permission error. No real credentials in the repo; `.env.example` holds placeholders only.
- `auth.jwt()` belongs to Supabase. Migrations must not create or replace anything in the `auth` schema; the stand-in lives only in `tests/database/support/`.
- A passing `npm run test:database` proves the SQL. It does not prove Supabase Auth, API keys or PostgREST behaviour; do not describe hosted behaviour as verified because of it.
- ZIP distances are the five hardcoded sample values. Do not use a map API or real distances.
- Use the names in `docs/decision-log.md` (`zipCode` / `zip_code`, `deliveryFeeCents` / `delivery_fee_cents`, `additionalBales` / `additional_bales`).
- Never tell a customer a delivery is confirmed. Every saved request still needs a staff call.
- Client components must not import `lib/validation` or `lib/delivery-requests/submit.ts` (they pull in the phone library). Import types from `lib/delivery-requests/types.ts` only.
- Never log a request, a name or a phone number. Save failures log a reason and an error code only.
- Out of scope: staff dashboard, customer accounts, payments, anything not in `docs/requirements.md`.
