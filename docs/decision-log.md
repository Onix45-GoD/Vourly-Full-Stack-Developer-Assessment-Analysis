# Decision log

Decisions are listed in the order they were made. Each was proposed by Claude Code and approved, or corrected, by Johnrie Ellaga.

## Stage 1: requirements

| # | Decision | Reason |
|---|---|---|
| D1 | Save every valid submission, with an `outcome` of `eligible`, `below_minimum`, `custom_quote` or `unsupported_zip`. Invalid input is never saved. | The brief does not say whether non-qualifying requests are saved. Custom-quote and unsupported-ZIP customers are leads who need a call back. |
| D1a | Never imply a delivery is confirmed. | Even an eligible request needs staff confirmation; the real business calls to confirm every online order. |
| D2 | Unsupported-ZIP message: `We don't have a delivery distance for ZIP [ZIP]. Call for a quote: (352) 528-1255`. | The brief gives no exact wording. This invents no distance and uses the brief's phone number. |
| D3 | No business maximum on bales. Accept 1 to 2,147,483,647. | The brief sets no cap. The PostgreSQL `integer` limit is a technical bound, not an invented rule. |
| D4 | The original brief PDF stays local and is git-ignored. | It is Vourly's document. |
| D5 | Submit the Claude Code session transcript, not a Loom. | The brief allows either. |

### Assumptions approved in Stage 1

1. Phone: accept common US formats, store as `+1XXXXXXXXXX`, reject extensions.
2. Bale count: digits only, so `10.0` and `1e3` are rejected.
3. Name: at most 100 characters after trimming.
4. Below-minimum message shows the zone, fee, minimum and exact additional quantity.
5. Staff authorisation uses Supabase `app_metadata`, never `user_metadata`.
6. RLS is verified by a reproducible script using anonymous, non-staff and staff access.
7. Each valid resubmission creates a separate record. There is no de-duplication.

## Stage 2: architecture

| # | Decision | Reason |
|---|---|---|
| A1 | A `BEFORE INSERT` trigger derives `id`, `created_at` and every calculated column. It is the primary security boundary. | "The public can insert" means anyone can call the Supabase Data API directly and bypass the Next.js server. The trigger discards whatever a caller sends for calculated columns. |
| A2 | Column-level `INSERT` grant on the five customer columns only, as a second layer. | A forgery attempt fails loudly instead of being silently ignored. If this does not work through the Data API, it is dropped and the trigger remains; RLS is not weakened. |
| A3 | `CHECK` constraints on the customer columns only. | They re-check format and range for direct API callers. |
| A4 | No secret or service-role key in the app. The server inserts with the publishable key, as the `anon` role. | The normal submission flow runs under the intended RLS model. |
| A5 | The server never reads back the inserted row. | The public role has no read access. |
| A6 | Delivery rules exist in TypeScript (what the customer sees) and in the SQL trigger (what is stored). A parity integration test compares them. | The server cannot read the stored row, so it must compute the displayed result itself. |
| A7 | Plain TypeScript validation with `libphonenumber-js` for phone numbers. No schema library. | Five fields do not need an abstraction; phone parsing does need a maintained library. |
| A8 | Staff role set with the documented `auth.admin.updateUserById()` from a local, git-ignored script. The secret key lives in `.env.admin.local`, which Next.js does not load. | The documented method needs a secret key; keeping it out of the app and the repository limits its exposure. |
| A9 | `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY`, both server-side. | The browser submits through a Server Action and never calls Supabase. |
| A10 | Integration tests run against a hosted Supabase project, separately from unit tests. No local Docker. | Unit tests must run with no credentials. |
| A11 | Fees are stored as integer cents (4000, 5500). | Avoids decimal money values. |

### Names

| Concept | TypeScript | SQL column |
|---|---|---|
| Name | `customerName` | `customer_name` |
| Phone | `phone` | `phone` |
| ZIP | `zipCode` | `zip_code` |
| Bale type | `baleType` | `bale_type` |
| Bale count | `baleCount` | `bale_count` |
| Outcome | `outcome` | `outcome` |
| Distance | `distanceMiles` | `distance_miles` |
| Zone | `zone` | `zone` |
| Fee | `deliveryFeeCents` | `delivery_fee_cents` |
| Minimum | `minimumBales` | `minimum_bales` |
| Shortfall | `additionalBales` | `additional_bales` |

## Stage 3: project initialisation

| # | Decision | Reason |
|---|---|---|
| I1 | Scaffold with `create-next-app` in a temporary folder, then copy files in. | The project folder already held the brief, `.gitignore` and `README.md`; nothing was overwritten. |
| I2 | Keep the scaffold's `next.config.ts` defaults, including `cacheComponents`. | They are the current Next.js defaults; departing from them needs a reason. |
| I3 | Keep the generated `AGENTS.md` and import it from `CLAUDE.md`. | `next dev` re-creates it, and it tells coding agents to read the Next.js docs bundled in `node_modules`. |
| I4 | No `vite-tsconfig-paths`, jsdom or Testing Library. The `@/` alias is set directly in the Vitest configs. | The planned tests cover pure functions and a Server Action, not rendered components. |
| I5 | `@supabase/supabase-js` is not installed yet. | It is added with the database stage, when it is first used. |
| I6 | The default template images in `public/` were not copied. | They are unused. |
| I7 | System font stack instead of the scaffold's `next/font/google` Geist fonts. | The first `npm run build` failed because the fonts could not be downloaded from Google. A build should not depend on a network request. |

## Stage 3.1: environment stability review

| # | Decision | Reason |
|---|---|---|
| E1 | Standardise on Node.js 24 LTS: `.nvmrc` contains `24` and `engines.node` is `24.x`. | The project was initialised on Node 25.9.0, which reached end-of-life on 1 June 2026 and was never an LTS line. Node 24 is LTS until April 2028 and satisfies Next.js 16 (20.9 or later) and Vitest 4. A range such as `>=22` was rejected because it also permits non-LTS versions. |
| E2 | Stay on ESLint 9.39.5 despite npm's "no longer supported" warning. | ESLint 9 reached end-of-life on 6 August 2026, but three plugins bundled by `eslint-config-next` 16.4.6 (`eslint-plugin-import`, `eslint-plugin-jsx-a11y`, `eslint-plugin-react`) declare support only up to ESLint 9. Forcing ESLint 10 would mean overriding peer dependencies. ESLint is a development tool and is not part of the running app. |
| E3 | Keep `cacheComponents` and `partialPrefetching` enabled in `next.config.ts`. | They are the scaffold defaults, and the bundled Next.js docs say both will be enabled everywhere in the next major release. A trial build without them produced the same static output, so they change nothing observable here. |
| E4 | Keep the optional platform dependencies in the lockfile. | `@img/sharp-wasm32` and `@emnapi/runtime` are optional WebAssembly builds of `sharp`, which Next.js depends on. They appeared as "extraneous" only after an interrupted first install; a clean `npm ci` does not install them on Windows x64. |
| E5 | Keep the generated `AGENTS.md` unchanged. | It holds one block managed by Next.js, which `next dev` restores if removed. It does not contradict `CLAUDE.md`. |
| E6 | `.gitattributes` with `* text=auto eol=lf`, and image and PDF types marked binary. | Git on the development machine has `core.autocrlf=true`. This keeps line endings identical on Windows and Linux. No existing file changed. |
| E7 | No upgrade of Next.js, React or unrelated dependencies. | Nothing required one. |

## Stage 4: delivery rules engine

| # | Decision | Reason |
|---|---|---|
| R1 | Tests were written first and run red before any rule code existed. Expected values are hand-written literals from the brief, never computed by the code under test. | A test that derives its expectation from the implementation cannot catch a wrong rule. |
| R2 | `evaluateDelivery()` throws `InvalidDeliveryInputError` for an invalid bale type or bale count, instead of returning a fifth outcome. | Only four outcomes are approved. Invalid input is a validation failure and must never produce a delivery result. The check runs before the ZIP lookup, so an unsupported ZIP cannot bypass it. |
| R3 | ZIP format is not checked in the rules engine. Any value not in the list is `unsupported_zip`. | Format is the validator's job. The engine's only question is whether a distance exists. |
| R4 | ZIP distances are held in a `Map`, not a plain object. | A plain object would resolve inherited names such as `constructor` and return a function as a "distance". |
| R5 | Every result has the same six properties, with `null` where a value does not apply. | The shape matches the calculated database columns one-to-one, which keeps the planned parity test simple. Database naming conversion is not in this module. |
| R6 | `zoneForDistance()` is exported and tested directly, including negative, `NaN` and infinite distances. | It lets the boundaries be tested independently of the five fixtures. |
| R7 | The eligible message is `Zone 1 delivery fee: $40.` It does not mention confirmation. | The "request received, staff will call to confirm" notice belongs to the form, which is a later stage. |

## Stage 5: customer input validation

| # | Decision | Reason |
|---|---|---|
| V1 | Plain TypeScript in `lib/validation/`: `types.ts` (input, field error and result types), `phone.ts` (phone normalisation) and `customer-input.ts` (`validateCustomerInput()`). No schema library. | Five fields do not need a framework. The module is pure: no network, database, environment variables or clock. |
| V2 | `validateCustomerInput(input: unknown)` returns `{ success: true, data }` or `{ success: false, fieldErrors, formError? }`. It never throws for bad input. Each field error has a stable `code` and a customer-facing `message`. | It sits on the trust boundary, so it accepts anything. Codes keep tests independent of wording. Messages never repeat what the customer typed. |
| V3 | Phone numbers are parsed with `libphonenumber-js/max`, with `extract: false` and `US` as the default country. | The `max` metadata gives the strictest range checks. `extract: false` requires the whole string to be the number, so text around a number is refused. The module is server-side only. |
| V4 | A phone number is accepted only when `country === "US"`, `isValid()` is true and there is no extension. | The +1 calling code is shared. Canadian and Caribbean numbers are rejected, and so are US territories that have their own region code, such as Puerto Rico and Guam. "Valid" means the digits match a US numbering range, not that the number is in service. |
| V5 | Before parsing, the phone input must contain only digits, spaces and `( ) . + -`, and be at most 32 characters after trimming. | It gives a second, library-independent refusal of extensions, letters, full-width digits and injected text. |
| V6 | Phones are stored as E.164, `+1` followed by ten digits. The result is also checked against the same pattern the database constraint will use. | One format for staff, and the app can never produce a value the database would refuse. |
| V7 | Names are trimmed and limited to 100 characters, counted in Unicode code points with `Array.from()`. | PostgreSQL's `char_length()` counts code points, while JavaScript's `.length` counts UTF-16 units. An emoji is one character in the database and two units in JavaScript. |
| V8 | Names are not restricted to any alphabet. Only control characters and unpaired surrogates are refused. | International names, apostrophes and hyphens must work. PostgreSQL text cannot store a NUL character, and an unpaired surrogate is not valid Unicode. |
| V9 | ZIP validation checks format only: exactly five ASCII digits, kept as a string and not trimmed. | A well-formed ZIP that is not one of the five fixtures is valid input. It continues to the rules engine and becomes `unsupported_zip`. Malformed and unsupported are different things. |
| V10 | Bale count must be a string of ASCII digits only. Signs, decimals, exponents, separators and whitespace are refused, and nothing is rounded. Leading zeros are accepted, so `007` is 7. | The value arrives from a form as text. Length is compared before conversion, so a very long digit string never becomes an imprecise number. The limit is imported from the rules engine, not repeated. |
| V11 | Any property other than the five customer fields makes the request fail with form error `unexpected_fields`. Only the object's own properties are read. | A caller must not be able to send `outcome`, `deliveryFeeCents` or similar and have it carried forward. The error does not name the offending property. |
| V12 | Bale type uses the `BALE_TYPES` list from Stage 4 and matches exactly. | No duplicate definition, and no guessing at `3 string` or `3-String`. |
| V13 | The Stage 4 rules engine was not changed and keeps its own defensive checks. | Validation and business rules stay separate. No minimum, zone or fee appears in the validation module. |

## Stage 6: customer-facing interface

| # | Decision | Reason |
|---|---|---|
| U1 | One page composed of server components (`SiteHeader`, `DeliveryZoneInformation`, `BusinessContact`, `SiteFooter`) and one client component, `DeliveryRequestForm`, which holds the form state and renders `DeliveryPreview`. `TextField` is the only shared input component. | Only the form needs browser state. Everything else is static HTML. No component library was added. |
| U2 | Colours and type follow farmersdirecthay.com: dark brown header, cream, gold, forest green, off-white page, Georgia headings and a system sans body. The values were read from the site's public stylesheet. The logo is replaced by a text wordmark. | The page should look like it belongs to the business. Colour values and system fonts are not proprietary assets; the logo image is, so it is not reused. |
| U3 | Light theme only. The scaffold's dark-mode colours were removed. | One tested palette, with contrast checked for every text and control pair. |
| U4 | The live preview is `getDeliveryPreview()` in `lib/delivery/preview.ts`, a pure helper that checks the three raw strings are well formed and then calls `evaluateDelivery()` and `deliveryResultMessage()`. | The rules stay in one place. The helper is unit tested without a browser. It returns `waiting` with the fields still needed, so the rules engine is never called with empty or malformed values. |
| U5 | The preview never shows the road-mile figure. It shows the zone, fee, minimum, the customer's order and any shortfall. | The five distances are synthetic test data. Showing "25.1 miles" would look like a real measurement. |
| U6 | Client components do not import `lib/validation`. The form uses HTML attributes and a few light hints. | `lib/validation` pulls in the phone library's 150 KB metadata, which is meant for the server. The server remains the authority on validity. The production client bundle was searched to confirm the library is absent. |
| U7 | The preview helper repeats two small format checks from Stage 5 (five-digit ZIP, digits-only bale count within range). | Importing them from `lib/validation` would bring the phone library into the browser, and Stage 5 was to stay unchanged. |
| U8 | The ZIP field keeps the first five ASCII digits of whatever is typed or pasted. Its length limit is enforced in code, not with a `maxLength` attribute. | Browser testing showed the browser applies `maxLength` before the clean-up runs, so a pasted " 32696" lost a digit. |
| U9 | The bale-count field refuses any edit that is not one to ten ASCII digits and keeps its previous value. It never strips characters. | Stripping would turn a pasted "1.5" into 15 and silently change the quantity. Refusing the edit cannot. |
| U10 | The submit button is disabled, with the notice "Request submission will be enabled after database integration." The form has no action and no submit handler. The block is marked TEMPORARY in the source for removal in Stage 10. | There is no backend yet. Nothing is submitted, stored or simulated, and no success message exists. |
| U11 | Source order is fields, estimate, send. From 1024px the estimate moves to a second column and stays in view while scrolling. | On a phone the customer sees the estimate before the send button. On a desktop the estimate sits beside the fields being edited. |
| U12 | Accessibility: a visible label on every input, hints and errors linked with `aria-describedby`, `aria-invalid` on a field with an error, a `fieldset` and `legend` for bale type, native radio buttons, one 3px focus ring style, `aria-live="polite"` on the estimate, status shown with an icon and words as well as colour, 44px or taller controls, and reduced-motion support. | These follow from the brief's "works well on a phone" and ordinary accessibility practice. |
| U13 | No bale-size descriptions, hours, email address, policies or other details were added. The business name is written as given for this stage, "Farmers Direct Hay & Feed LLC"; the website's footer spells it "Farmers Direct Hay and Feed LLC". | Nothing is invented. The spelling difference is noted for the reviewer. |
| U14 | Phone links dial `tel:+13525281255`, the number that is displayed. | The website's own `tel:` links point to a different number, (352) 558-9768, than the one it displays. The brief specifies (352) 528-1255. |
| U15 | Component tests render to an HTML string with `react-dom/server`. jsdom, Testing Library and Playwright were not installed. | The server renderer is already a dependency. Typing and clicking were checked in headless Chrome with a throwaway script that is not part of the repository. |

## Stage 7: database schema and delivery calculation trigger

| # | Decision | Reason |
|---|---|---|
| S1 | One migration, `supabase/migrations/20261202140000_create_delivery_requests.sql`, creates one table, `public.delivery_requests`. No other tables, extensions, helper functions or ORM. | The brief needs one table. The five ZIP distances are hardcoded in a `CASE`, as the brief asks. |
| S2 | Columns: `id uuid`, `created_at timestamptz`, five customer columns (`customer_name`, `phone`, `zip_code`, `bale_type` as `text`; `bale_count` as `integer`) and six derived columns (`outcome`, `zone` as `text`; `distance_miles numeric(4,1)`; `delivery_fee_cents`, `minimum_bales`, `additional_bales` as `integer`). | The names and values match the Stage 4 TypeScript types one-to-one. Money is whole cents, never a floating-point type. `text` with `CHECK` constraints is used instead of enum types so a later change is an ordinary migration. |
| S3 | Customer-input `CHECK` constraints repeat the Stage 5 rules: name 1 to 100 characters by `char_length()`, no leading or trailing whitespace, no control characters; phone `^[+]1[2-9][0-9]{2}[2-9][0-9]{6}$`; ZIP `^[0-9]{5}$`; bale type one of two values; bale count above zero. | A caller can reach the database without the application. The phone pattern checks shape only; it does not replace the `libphonenumber-js` country check. |
| S4 | The whitespace check lists the characters JavaScript's `trim()` removes as explicit `\uXXXX` escapes, not `\s`. | PostgreSQL's `\s` is locale-dependent outside ASCII. Under a C locale it would miss a no-break space, so the database and the application would disagree. |
| S5 | A `BEFORE INSERT` row trigger, `populate_delivery_request_derived_fields()`, assigns `id`, `created_at` and all six derived columns on every insert, overwriting whatever was supplied, including explicit `NULL`s. | This is the security boundary: no caller can fabricate an outcome, fee, zone, minimum, distance, id or timestamp. |
| S6 | The trigger function is `SECURITY INVOKER` with `search_path = ''`, reads no tables and schema-qualifies the built-in functions it calls. `EXECUTE` is revoked from `PUBLIC`, `anon` and `authenticated`. | It needs no elevated rights. An empty search path stops name resolution through a caller-controlled schema. No `SECURITY DEFINER` was needed. |
| S7 | Three constraints tie the derived columns to the input: distance is fixed by ZIP, zone and fee and minimum are fixed by distance and bale type, outcome and additional bales are fixed by zone and bale count. | Together they allow exactly one set of derived values for any input, so an inconsistent row cannot be stored even if the trigger is disabled or bypassed. |
| S8 | Every comparison in those constraints that could meet a `NULL` uses `IS [NOT] NULL`, `IS NOT DISTINCT FROM` or `COALESCE(..., false)`. | A `CHECK` passes when its expression is `NULL`. Without this, a row claiming `eligible` with every derived column `NULL` would be accepted. |
| S9 | The delivery rules now exist in three places in one SQL file (trigger, distance constraint, zone constraint) and once in TypeScript. | PostgreSQL has no way to share a constant between a trigger and a `CHECK` without a helper function, which would be exposed as an API endpoint. If the copies disagree, inserts fail loudly instead of storing wrong data. |
| S10 | RLS is enabled with no policies, and all table privileges are revoked from `PUBLIC`, `anon` and `authenticated`. No access is granted in this migration. | Fail closed. Supabase projects may grant privileges on new tables automatically, and policies do not remove grants. |
| S11 | `service_role` is left with whatever the project grants it by default. It is not used by the application. | Only the three roles above were to be revoked. `service_role` bypasses RLS by design; it is the project's administrative key. This is noted for review. |
| S12 | The migration is wrapped in `begin; ... commit;` and is deliberately not idempotent. | It applies atomically when pasted into the SQL Editor or run with psql. A second run fails with "relation already exists" and changes nothing, which is safer than silently continuing over an existing table. |
| S13 | `supabase/tests/delivery_requests_smoke_test.sql` is a plain-SQL test with no pgTAP. It runs in one transaction that is rolled back, uses synthetic data, and fails with an error naming the check. | It can be pasted into the Supabase SQL Editor. Expected values are literals from the brief. |
| S14 | The smoke test disables the trigger inside its transaction to test the constraints on their own, then re-enables it. | Otherwise the trigger would correct every forged row before a constraint saw it, and the constraints would be untested. |
| S15 | The migration and smoke test were executed locally on PGlite (PostgreSQL 19 compiled to WebAssembly) from a temporary folder. PGlite was not added to the project. | No PostgreSQL, Docker or Supabase CLI is installed, and static review alone cannot prove SQL behaviour. Adding PGlite as a dev dependency would make these checks reproducible; that needs approval. |

## Stage 8: row level security and permissions

Final access model for `public.delivery_requests`:

| Caller | Insert the five customer columns | Insert any other column | Select | Update | Delete |
|---|---|---|---|---|---|
| `anon` | Yes | No | No (no privilege) | No | No |
| `authenticated`, not staff | Yes | No | Zero rows | No | No |
| `authenticated`, staff | Yes | No | Yes | No | No |

| # | Decision | Reason |
|---|---|---|
| P1 | A second migration, `20261202150000_secure_delivery_requests_access.sql`, holds all grants and policies. The Stage 7 migration was not modified. | A committed migration is history. Grants and policies belong together, and Supabase's docs say to bundle them in one migration. |
| P2 | The migration first revokes every table-level and column-level privilege from `PUBLIC`, `anon` and `authenticated`, then grants only what is needed. | The result does not depend on what a project granted automatically. `PUBLIC` is included because every role also holds whatever `PUBLIC` holds. |
| P3 | `INSERT` is granted on exactly five columns, `customer_name`, `phone`, `zip_code`, `bale_type` and `bale_count`, to `anon` and `authenticated`. There is no table-level `INSERT`. | A table-level grant would cover every column, including the derived ones. With column-level grants, an insert that names `outcome`, `delivery_fee_cents`, `id` or any other protected column is refused with "permission denied" before the trigger runs. |
| P4 | Column-level privileges are used although Supabase's docs do not recommend them "for most users". | The docs' concern is that a restricted role cannot use `select *` or write to the column at all. That is the intended behaviour here: the public role must not write those columns and has no read access anyway. The trigger remains the primary protection; this is a second layer. |
| P5 | `anon` has no `SELECT` privilege. `authenticated` has table-level `SELECT`, limited by a policy. | Anonymous callers are refused outright. Signed-in callers who are not staff run the query and get zero rows. |
| P6 | Two policies only. "Customers can submit delivery requests": `INSERT` to `anon, authenticated` with `CHECK (true)`. "Staff can read delivery requests": `SELECT` to `authenticated` using `(((select auth.jwt()) -> 'app_metadata') ->> 'role') = 'staff'`. | `CHECK (true)` is deliberate: the constraints validate the customer columns and the trigger calculates the rest, so the policy has nothing to judge. With no `UPDATE` or `DELETE` policy and no such grant, changing or removing rows is impossible for the API roles. |
| P7 | Staff are identified by `app_metadata.role = "staff"` in the verified JWT. `user_metadata` is never read. | Supabase documents `app_metadata` as not editable by the user and `user_metadata` as editable by the user and unsuitable for authorisation. Tests cover a user who writes "staff" into `user_metadata`, a top-level `role` claim, wrong case, arrays, objects and missing claims; none can read. |
| P8 | `auth.jwt()` is wrapped in a sub-select. | Supabase recommends it so PostgreSQL evaluates the function once per statement instead of once per row. |
| P9 | The application must insert without `RETURNING` or `.select()`. | `anon` has no `SELECT` privilege, and for a signed-in non-staff user the staff-only policy refuses the new row. Both were tested. Permissions are never loosened to get the row back. |
| P10 | `service_role` is not mentioned in either migration and keeps whatever the project gives it. No policy names it and nothing is granted to it. | It is Supabase's administrative role and bypasses RLS by design. The customer-facing application uses the publishable key and the `anon` role only. The secret key is never placed in application code, never sent to a browser, and is not needed for a customer insert. It must not be used to work around a permission error. |
| P11 | Staff test user (planned for Stage 9, not done yet): create the user in the Supabase dashboard, then set `app_metadata.role` to `"staff"` with the Admin API call `auth.admin.updateUserById()`, run from a local, git-ignored script whose secret key lives in `.env.admin.local`. The script reads the existing `app_metadata` first and merges, and the user must sign in again for the new claim to appear in their JWT. | This is the documented way to set `app_metadata`. Keeping the script and key out of the repository and out of the Next.js environment limits exposure of the secret key. |
| P12 | PGlite is added as an exact dev dependency, `@electric-sql/pglite@0.6.1`, and `npm run test:database` runs the real migrations and the SQL smoke test on it. | The identity, version and integrity hash were checked against the copy used in Stage 7 before installing. It needs no Docker, PostgreSQL server or Supabase project, and it is not shipped in the application. |
| P13 | The harness creates the roles `anon`, `authenticated` and `service_role`, grants them everything by default, and adds a test-only `auth` schema whose `auth.jwt()` body is copied from Supabase's own source. Roles are switched with `SET LOCAL ROLE` and claims are placed in `request.jwt.claims`. | The automatic grants make the migration's `REVOKE` statements do real work. The `auth.jwt()` stand-in exists only in `tests/database/support`; no migration creates or replaces anything in the `auth` schema. |
| P14 | The SQL smoke test's Stage 7 "nobody has access" section was replaced by ACCESS A to N. Sections A to M (rules, forged values, invalid input, constraints with the trigger off) are unchanged. | The fail-closed baseline is no longer the intended state. |
| P15 | The suite includes 30 deliberately broken migrations, and the smoke test must fail for each. | A security test that cannot fail proves nothing. Examples: `SELECT` granted to `anon`, a table-level `INSERT`, a policy reading `user_metadata`, an extra `UPDATE` policy, RLS disabled. |
| P16 | A known gap is recorded as a test: the database accepts a well-formed +1 phone number from another country, which the application rejects. | The database checks shape only. A direct API caller can store such a number. It cannot affect any derived value. |

### Supabase CLI and explicit transactions

Both migrations are wrapped in `begin; ... commit;`. I checked whether the Supabase CLI accepts that.

- **Evidence:** the CLI's current source (`supabase/cli`, branch `develop`, `apps/cli/src/command-internal/migration-apply.ts`) detects `BEGIN`, `COMMIT` and similar statements. Its comment reads: "A file with authored transaction boundaries owns those semantics; execute statements exactly as written and only record history after they all succeed."
- **Conclusion:** no incompatibility found. The CLI runs such a file statement by statement and issues `ROLLBACK` if one fails.
- **One consequence:** for a file without its own transaction, the CLI records the migration in its history table inside the same transaction as the migration. For a file with its own `COMMIT`, the history row is written afterwards. If that last write failed, the migration would be applied but not recorded.
- **Not verified:** I read the source; I did not run the CLI, and older CLI versions may behave differently. The Stage 7 migration was left as committed.

### Stage 6 QA follow-ups

Recorded for a later stage. Stage 6 was not reopened.

| # | Follow-up |
|---|---|
| Q1 | The ZIP field silently transforms pasted content: it keeps the first five digits and drops everything else, so invalid input can become a different, valid-looking ZIP without the customer noticing. |
| Q2 | The bale-count field refuses invalid edits without saying why. It needs clearer feedback. |
| Q3 | Browser interaction tests exist only as a throwaway script. They should become reproducible tests in the repository. |
| Q4 | Testing on real devices and in Safari and Firefox is still outstanding, as is screen-reader testing. |

## Stage 9: hosted Supabase project

| # | Decision | Reason |
|---|---|---|
| H1 | Environment variables stay server-only: `SUPABASE_URL` and `SUPABASE_PUBLISHABLE_KEY` in `.env.local`, with no `NEXT_PUBLIC_` prefix. | The browser never talks to Supabase. The Stage 9 instructions briefly suggested public names; this was raised and the Stage 2 decision was confirmed. |
| H2 | The secret key lives only in `.env.admin.local`, which Next.js does not load, and is read only by git-ignored scripts in `local-admin/`. | The app must not be able to see it, even on the server. |
| H3 | API keys and tokens are entered at hidden prompts in local scripts, never typed into the conversation or a command line. | They must not reach the session transcript or shell history. |
| H4 | The Supabase CLI is an exact dev dependency (`supabase@3.5.0`) and is run with `npx`. | A pinned version gives the same behaviour locally and in CI. |
| H5 | Migrations are applied by the CLI on a GitHub Actions runner, not from the development machine. | The development network blocks PostgreSQL ports and the CLI has no HTTPS mode. The Management API can apply SQL over HTTPS, but its documentation has no caller-supplied version field and does not state its transaction behaviour, so the recorded history could have differed from the file names. |
| H6 | The workflow applies migrations only when a tag named `db-apply/...` is pushed. Ordinary pushes run a dry run only. | Applying needs a deliberate, separate action taken after the dry run has been read and approved. |
| H7 | The workflow connects with a session-pooler database URL built on the runner from the `SUPABASE_DB_PASSWORD` secret. No Supabase access token is used. | Linking needs a token with project admin permissions. The trade-off, accepted knowingly: the URL is passed to the CLI as a process argument on the temporary runner. It is never written to a file and is masked in the logs. |
| H8 | CLI output is repeated as workflow annotations by `.github/scripts/run-cli.sh`. | The dry run and any failure can be read from the run summary without signing in to download raw logs. |
| H9 | Temporary test users are created with `auth.admin.createUser()` and promoted with `auth.admin.updateUserById()`, then deleted in the same run. This replaces the plan in P11 to create the staff user in the dashboard. | Random addresses and passwords that exist for seconds leave nothing to store or leak. Sign-ups stay disabled throughout. |
| H10 | `service_role` was left without access to `delivery_requests` when the hosted project turned out not to grant it automatically. | The decision in P10 was not to modify `service_role`. Cleanup of synthetic rows is done in the SQL Editor instead. |
| H11 | Stage 9 is several commits instead of one. | The configuration had to be pushed before the dry run could run, and the workflow needed three small fixes that are clearer as separate commits. |

### Open items after Stage 9

- The secret API key that was pasted into the conversation should be rotated if that has not been done.
- The sanitized transcript must have both pasted key values redacted.
- `config.jsonc` describes a local stack only and has not been pushed to the hosted project; hosted Auth settings were set in the dashboard.
- The Data API's list of exposed schemas was not confirmed from the dashboard.

## Stage 10: request submission

| # | Decision | Reason |
|---|---|---|
| T1 | The Server Action is thin. Validation, the rules and the result live in `lib/delivery-requests/submit.ts`, which receives the save function as a parameter. | The logic is tested without Next.js, a network or credentials, and the tests can make the save fail on purpose. |
| T2 | All submitted fields are passed to the validator, except the `$ACTION_` entries React adds. | A forged extra field such as `outcome` is refused as a whole request, not silently ignored. |
| T3 | The insert names exactly five columns and never reads the row back. | Decision P9. The receipt is built from the server's own evaluation of the same input, not from the stored row. |
| T4 | The receipt comes from `evaluateDelivery()` on the server; the stored values come from the SQL trigger. | The public cannot read rows. The two implementations are compared over 396 inputs by `npm run test:database`, and the stored rows were read back by staff in the browser check. |
| T5 | The state returned to the browser holds the ZIP code, bale type, bale count and delivery result only. | Next.js advises returning only what the page renders. No id, timestamp, name or phone number leaves the server. |
| T6 | Every valid request is saved, whatever its outcome, and the receipt never says a delivery is confirmed. | Decision D1. |
| T7 | Two different failure messages. "Nothing was saved" is used only when the server knows the insert failed. When the browser gets no answer, the message says the request could not be confirmed. | After a dropped connection the request may or may not have been stored, so claiming either would be a guess. |
| T8 | Save failures are logged as a reason and a database error code. The request, the error message and its details are never logged. | Database error text can contain the submitted row, including the phone number. |
| T9 | A submit guard in the form blocks a second submission while one is in flight. | The disabled state of the button takes effect one render late; the browser check showed a double click storing two rows. |
| T10 | The form receives the Server Action as a prop from the page. | The component can be rendered in unit tests without importing server-only code. |
| T11 | The action is wrapped in a client function to catch a lost connection. | Without it a network failure would surface as an unhandled error. The cost: the form no longer works with JavaScript switched off. That was already impractical because the fields are React-controlled. |
| T12 | No automated tests run against the hosted project. | Rows cannot be deleted through the API by design, so every run would leave data behind. Hosted behaviour was checked with one-off, git-ignored scripts and cleaned up by hand. |
| T13 | No rate limiting, CAPTCHA or duplicate detection was added. | Not in the brief. It is the main known gap for a public form and is listed as a risk. |
