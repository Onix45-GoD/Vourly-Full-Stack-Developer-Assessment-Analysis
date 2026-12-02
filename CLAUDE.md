# Farmers Direct Hay Delivery Request

A small Next.js (App Router) + TypeScript app. A customer requests hay delivery and sees the delivery fee, or why the order does not qualify yet. Every valid request is saved in Supabase.

@AGENTS.md

## Commands

- `npm run dev` - start the dev server
- `npm run lint` / `npm run typecheck` / `npm run build`
- `npm test` - unit tests; must pass with no Supabase credentials
- `npm run test:integration` - security and parity checks against the hosted Supabase project in `.env.local`

## Layout

- `app/` - page and Server Action
- `components/` - form and result UI
- `lib/delivery/` - ZIP distances, delivery rules, customer messages
- `lib/validation/` - server-side input validation
- `lib/supabase/` - server-only Supabase client
- `supabase/migrations/` - table, trigger, grants and RLS policies
- `supabase/tests/` - SQL smoke test, run by hand in the Supabase SQL Editor
- `docs/` - requirements, decision log, progress

## Rules

- Never disable Row Level Security or loosen a grant to make something work. Stop and explain the problem instead.
- The public role may only INSERT the five customer columns. Never add `.select()` after an insert: the public cannot read rows.
- The `BEFORE INSERT` trigger is the security boundary. It derives every calculated column, whatever the caller sent.
- The delivery rules exist twice: `lib/delivery/rules.ts` and the SQL trigger. Change both together and run `npm run test:integration`.
- No secret or service-role key in the app. No real credentials in the repo; `.env.example` holds placeholders only.
- ZIP distances are the five hardcoded sample values. Do not use a map API or real distances.
- Use the names in `docs/decision-log.md` (`zipCode` / `zip_code`, `deliveryFeeCents` / `delivery_fee_cents`, `additionalBales` / `additional_bales`).
- Never tell a customer a delivery is confirmed. Every saved request still needs a staff call.
- Out of scope: staff dashboard, customer accounts, payments, anything not in `docs/requirements.md`.
