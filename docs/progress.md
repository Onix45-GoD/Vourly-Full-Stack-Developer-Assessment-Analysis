# Progress

## Stages

| Stage | Scope | Status |
|---|---|---|
| 0 | Workspace prepared | Done |
| 1 | Requirements analysis | Done, approved |
| 2 | Technical architecture | Done, approved |
| 3 | Project initialisation and Git workflow | Done, approved |
| 3.1 | Environment stability review | Done |
| 4 | Delivery rules engine and unit tests | Done, approved |
| 5 | Customer input validation and unit tests | Done, approved |
| 6 | Customer-facing interface and live delivery preview | Done, approved |
| 7 | Database schema and delivery calculation trigger | Done, approved. Applied to the hosted project in Stage 9 |
| 8 | Row level security, grants and the local database test suite | Done, approved. Applied to the hosted project in Stage 9 |
| 9 | Supabase project setup and live database verification | Done, approved |
| 10 | Server Action and request submission | Done, awaiting approval |
| Later | Final documentation and pull request | Pull request #1 open; description drafted for review |

## Environment

| Tool or package | Version |
|---|---|
| Node.js | 24.23.0 (LTS) |
| npm | 11.21.3 |
| Git | 2.47.1 (Windows) |
| next | 16.4.6 |
| react, react-dom | 19.3.0 |
| typescript | 5.9.3 |
| tailwindcss | 4.3.3 |
| eslint | 9.39.5 |
| eslint-config-next | 16.4.6 |
| vitest | 4.1.12 |
| libphonenumber-js | 1.13.17 |
| @supabase/supabase-js | 2.120.0 (installed in Stage 9; not used by the app until Stage 10) |
| supabase (CLI, dev dependency) | 3.5.0 |

## Latest verification (Stage 3.1, Node 24.23.0)

| Command | Result |
|---|---|
| `npm ci` | Passed: 395 packages added, 0 vulnerabilities, lockfile unchanged |
| `npm run lint` | Passed, no findings |
| `npm run typecheck` | Passed |
| `npm test` | Passed: 1 file, 3 tests |
| `npm run build` | Passed: `/` and `/_not-found` prerendered as static |
| `npm ls` | Clean, no extraneous packages |
| `npm run test:integration` | Not run. It has no test files until the database stage. |

## Stage 4 verification (Node 24.23.0)

| Command | Result |
|---|---|
| `npm test`, before implementation | Failed as intended: 4 suites could not import the missing modules |
| `npm test`, after implementation | Passed: 5 files, 133 tests (rules 87, ZIP fixtures 17, messages 13, currency 13, `.env.example` 3) |
| `npm run lint` | Passed, no findings |
| `npm run typecheck` | Passed |
| `npm run build` | Passed |
| `git diff --check` | No whitespace errors |

Five deliberate faults were introduced one at a time to confirm the tests detect them; all five made the suite fail, and the file was restored each time:

| Fault | Failing tests |
|---|---|
| 25.0 boundary made exclusive | 11 |
| 40.0 boundary made exclusive | 11 |
| Zone 2 two-string minimum changed from 40 to 39 | 11 |
| Zone 1 fee changed from 4000 to 4500 cents | 19 |
| Upper limit on bale count removed | 3 |

## Stage 5 verification (Node 24.23.0)

| Command | Result |
|---|---|
| `npm test`, before implementation | Failed as intended: 3 new suites could not import the missing modules; the 133 existing tests passed |
| `npm test`, after implementation | Passed: 8 files, 406 tests |
| `npm run lint` | Passed, no findings |
| `npm run typecheck` | Passed |
| `npm run build` | Passed |
| `git diff --check` | No whitespace errors |

Test counts: customer input 195, phone 66, validation-to-rules 12, plus the 133 from earlier stages.

Twelve deliberate faults were introduced one at a time, and the files were restored each time:

| Fault | Result |
|---|---|
| US country check removed | Caught, 11 tests failed |
| `isValid()` check removed | Not caught at first. Six tests for unassigned area codes were added; now caught, 5 tests fail |
| Phone character allow-list removed | Caught, 1 |
| Name length counted in UTF-16 units | Caught, 1 |
| Name control-character check removed | Caught, 5 |
| ZIP allowed to exceed 5 digits | Caught, 1 |
| Bale count allowed decimals | Caught, 4 |
| Bale count upper limit removed | Caught, 2 |
| Unexpected properties accepted | Caught, 19 |
| Inherited properties read | Caught, 1 |
| Extension check removed | Not caught: the character allow-list already refuses every extension format |
| Strict parsing turned off | Not caught: the character allow-list already refuses surrounding text |

The last two are overlapping layers, kept on purpose. Each is unreachable by a test while the other is in place.

## Stage 6 verification (Node 24.23.0)

| Command | Result |
|---|---|
| `npm test` | Passed: 10 files, 471 tests |
| `npm run lint` | Passed, no findings |
| `npm run typecheck` | Passed |
| `npm run build` | Passed: `/` prerendered as static |
| `git diff --check` | No whitespace errors |

New tests: preview helper 36, component rendering 29. The preview tests were written first and failed until the helper existed.

Client bundle: the 10 client JavaScript files (571 KB before compression) were searched for four strings that occur throughout `libphonenumber-js`. None was found. The same search did find the app's own preview text, which shows the search works.

### Browser check

Run in headless Chrome 158 against the production build (`next start`), using a throwaway script that is not in the repository.

| Width | Horizontal overflow | Layout |
|---|---|---|
| 320px | None | Stacked: fields, estimate, send |
| 375px | None | Stacked: fields, estimate, send |
| 768px | None | Stacked: fields, estimate, send |
| 1024px | None | Two columns: fields and send, estimate |
| 1440px | None | Two columns: fields and send, estimate |

At every width no element extended past the viewport, no control was shorter than 44px, and the browser console showed no errors or warnings.

39 interaction checks passed, covering: Zone 1 and Zone 2 eligible and below-minimum, custom quote, unsupported ZIP, empty fields, invalid quantity, invalid ZIP format, switching bale type, changing quantity, changing ZIP, `tel:` links, pasted input, field errors, keyboard order, arrow keys in the radio group, the disabled submit button, and Enter not submitting.

Contrast was calculated for 18 colour pairs. All text pairs are 4.5:1 or higher and the input border and focus ring are 3:1 or higher.

Problems the browser check found, all fixed before the final run:

- The header wordmark wrapped onto two lines at 320px.
- The estimate appeared after the send button on a phone.
- Pasted text was cut by `maxLength` before it was cleaned, so " 32696" lost a digit and "1.5" bales became 15.
- A focused radio button showed two focus rings.
- The disabled button label (4.09:1) and the placeholder text were below 4.5:1.

Not tested: real phones and tablets, Safari and Firefox, and screen readers.

## Stage 7 verification (Node 24.23.0)

### What has and has not been executed

| Target | Status |
|---|---|
| The Supabase project | **Not executed.** No Supabase project exists yet. The migration has not been applied and the smoke test has not been run there. This is left for Stage 9. |
| A local PostgreSQL, Docker or Supabase CLI | Not available on the development machine. |
| PGlite 0.6.1 (PostgreSQL 19.0 compiled to WebAssembly, UTF-8, C locale) | **Executed**, from a temporary folder outside the repository, with roles and default grants set up to imitate a Supabase project. |

PGlite is real PostgreSQL, but it is not Supabase: the PostgreSQL version, locale, role setup and Data API are different. The results below show the SQL is correct PostgreSQL. They do not show how it behaves through the Supabase Data API.

### Results on PGlite

| Check | Result |
|---|---|
| Migration applies | Passed |
| Smoke test | Passed: no failed check, 0 rows left behind |
| Second application of the migration | Fails with "relation already exists" and changes nothing, as intended |
| Trigger fires for a role with no `EXECUTE` on the trigger function | Confirmed |
| Direct call of the trigger function | Refused for every role |
| SQL trigger compared with `evaluateDelivery()` | 396 inputs (11 ZIPs, 2 bale types, 18 quantities), 0 mismatches |
| Preview of Stage 8: column-level insert grant | The five input columns insert; naming `outcome`, `delivery_fee_cents`, `id` or `created_at` is refused; `INSERT ... RETURNING` is refused without `SELECT` |

22 deliberate faults were introduced into the migration one at a time, each on a fresh database. The smoke test failed for all 22: both zone boundaries (in the trigger alone and in the trigger and constraints together), a wrong fee, a wrong minimum, a wrong ZIP distance, id and timestamp not regenerated, a derived column left unreset, the trigger missing, two `NULL`-handling faults, five loosened input constraints, RLS not enabled, table privileges not revoked and function `EXECUTE` not revoked.

### Application regression checks

| Command | Result |
|---|---|
| `npm test` | Passed: 10 files, 471 tests |
| `npm run lint` | Passed, no findings |
| `npm run typecheck` | Passed |
| `npm run build` | Passed |
| `git diff --check` | No whitespace errors |

## Stage 8 verification (Node 24.23.0)

### What has and has not been verified

| Target | Status |
|---|---|
| The Supabase project | **Not verified.** No project exists yet. Neither migration has been applied, and the smoke test has not been run there. |
| `npm run test:database` on PGlite 0.6.1 (PostgreSQL 19.0, WebAssembly) | **Run.** Results below. |

The local suite proves the SQL: grants, policies, constraints and the trigger behave as intended when a statement runs as a given role with given JWT claims. It does **not** prove any of the following, which need a hosted project and are left for later stages:

- that Supabase Auth issues and verifies a token carrying `app_metadata.role`;
- that the API gateway maps a publishable key to `anon` and a signed-in user to `authenticated`;
- that PostgREST builds an insert naming only the five columns, or how it reports errors;
- that the Data API exposes the table as expected;
- that the migrations behave the same on the hosted PostgreSQL version;
- that the real `auth.jwt()` matches the copy used in the tests.

### Database test results

| File | Tests | What it covers |
|---|---|---|
| `tests/database/smoke-test.test.ts` | 35 | The SQL smoke test on a fresh database, and 30 deliberately broken migrations that it must catch |
| `tests/database/access.test.ts` | 64 | Each kind of caller, one scenario per test, plus the privilege matrix |
| `tests/database/parity.test.ts` | 43 | SQL trigger against `evaluateDelivery()` for 396 inputs; database constraints against `validateCustomerInput()` |
| `tests/database/migrations.test.ts` | 12 | Migration order, fail-closed state after the first migration, re-application, `service_role` unchanged |
| **Total** | **154** | |

All 154 passed, run from a clean `npm ci`. The suite takes about 40 seconds.

The scenario tests were also checked by temporarily breaking the access migration on disk in four ways (policy reading `user_metadata`, table-level `INSERT`, `SELECT` granted to `anon`, `UPDATE` and `DELETE` granted to `authenticated`). Between 4 and 28 tests failed each time, and the file was restored afterwards.

### Other checks

| Command | Result |
|---|---|
| `npm ci` | Passed: lockfile unchanged |
| `npm test` | Passed: 10 files, 471 tests |
| `npm run lint` | Passed, no findings |
| `npm run typecheck` | Passed |
| `npm run build` | Passed |
| `git diff --check` | No whitespace errors |
| `npm ls` | Clean |

## Stage 9 verification (hosted Supabase project)

Project `vourly-hay-delivery-assessment`, reference `cryuuybloacejiiifcim`, Free plan, region `us-east-1`.

### Status of each item

| Item | Status |
|---|---|
| Public sign-ups disabled; email the only sign-in provider | VERIFIED ON HOSTED SUPABASE |
| Data API refuses requests with no API key | VERIFIED ON HOSTED SUPABASE |
| Both migrations applied by the Supabase CLI; remote history equals the local files | VERIFIED ON HOSTED SUPABASE |
| Table has the 13 expected columns | VERIFIED ON HOSTED SUPABASE |
| SQL smoke test (rules, trigger, constraints, grants, policies) | VERIFIED ON HOSTED SUPABASE |
| Anonymous insert with the publishable key; no read, update or delete | VERIFIED ON HOSTED SUPABASE |
| Forged columns and invalid data refused through the real API | VERIFIED ON HOSTED SUPABASE |
| Staff read with a real signed-in session; non-staff sees zero rows | VERIFIED ON HOSTED SUPABASE |
| `user_metadata` cannot grant staff access | VERIFIED ON HOSTED SUPABASE |
| SQL trigger equals `evaluateDelivery()` over 396 inputs | VERIFIED IN PGLITE ONLY |
| The 30 deliberately broken migrations are caught | VERIFIED IN PGLITE ONLY |
| The application submitting a request | NOT VERIFIED (Stage 10) |
| Staff role change taking effect only after a token refresh | NOT VERIFIED |
| Behaviour under load or abuse (no rate limiting exists) | NOT VERIFIED |

### How the migrations were applied

The development network blocks outbound PostgreSQL connections (the pooler host times out on ports 5432 and 6543), and the CLI has no HTTPS mode. The CLI therefore runs on a GitHub Actions runner: `.github/workflows/supabase-migrations.yml`.

| Step | Result |
|---|---|
| Remote migration history read through the Management API before any change | 0 records |
| Dry run on the runner (commit `a9c6b82`) | "Would push" exactly the two migration files; no warnings |
| Apply, triggered by tag `db-apply/2026-12-03-initial` after explicit approval | Both files applied; "Finished supabase db push." |
| Migration history after | `20261202140000` and `20261202150000` present locally and remotely |

### SQL smoke test on the hosted database

`supabase/tests/delivery_requests_smoke_test.sql` was run unchanged in the dashboard SQL Editor. Result: "delivery_requests smoke test completed with no failed check", `leftover_test_rows = 0`.

### Real API checks

A local, git-ignored script ran 19 checks through the Data API and Supabase Auth, plus 3 cleanup checks. All 22 passed.

| Caller | Checked | Result |
|---|---|---|
| Anonymous (publishable key) | Insert for every outcome and both zone boundaries | HTTP 201, no row returned |
| Anonymous | Insert asking for the row back; select; update; delete | Each refused with `42501` |
| Anonymous | Insert naming each of the 8 protected columns | Each refused with `42501` |
| Anonymous | 6 kinds of invalid customer data | Each rejected with `23514` |
| Anonymous | Sign-up | Refused, `signup_disabled` |
| Signed-in, not staff | Select | 0 rows |
| Signed-in, not staff | Select after writing role "staff" into `user_metadata` and refreshing the session | 0 rows |
| Signed-in, not staff | Insert; update; delete | Insert accepted; update and delete refused |
| Signed-in staff | Select | Exactly the 7 rows the run inserted, each with the outcome, distance, zone, fee and minimums from the brief |
| Signed-in staff | Update; delete | Refused with `42501` |

Expected values were literals from the brief. The two temporary Auth users were created with the Admin API, used once and deleted; 0 Auth users remain.

### Findings

- **The secret key cannot read the table.** A select with the secret key returns HTTP 403, `42501`. This project does not grant `service_role` access to new tables automatically. `service_role` was left untouched, as decided. The app does not use that key, so nothing depends on it.
- **Synthetic rows remain until removed by hand.** Nobody can delete rows through the API. The 7 rows from the API run (names starting `API TEST`) must be deleted in the SQL Editor.

### Regression checks

| Command | Result |
|---|---|
| `npm ci` | Passed: lockfile unchanged |
| `npm test` | Passed: 10 files, 471 tests |
| `npm run test:database` | Passed: 4 files, 154 tests (PGlite) |
| `npm run lint` | Passed, no findings |
| `npm run typecheck` | Passed |
| `npm run build` | Passed |
| `git diff --check` | No whitespace errors |
| `npm ls` | Clean |
| `node local-admin/check-project.mjs` (git-ignored) | 19 passed, 0 failed |
| `node local-admin/verify-hosted-api.mjs` (git-ignored) | 22 passed, 0 failed |

## Stage 10 verification (request submission)

### What was built

- `app/actions.ts`: the Server Action. It reads the form data, and hands it to the submission logic.
- `lib/delivery-requests/submit.ts`: validates, evaluates the delivery rules, stores the request, and returns a state shaped for the page.
- `lib/delivery-requests/store.ts`: the single database operation, an insert of five columns with no row read back.
- `lib/supabase/server-client.ts`: server-only client using the publishable key.
- `components/delivery-request-form.tsx`: the send button is enabled; server messages, a sending state, a receipt and a problem notice were added. The temporary Stage 6 notice is gone.

### Unit tests

| File | Tests | What it covers |
|---|---|---|
| `tests/unit/delivery-requests/submit.test.ts` | 39 | Each outcome saved once with values from the brief; invalid and forged requests never stored; save failures never reported as success; form-data reading |
| `tests/unit/delivery-requests/store.test.ts` | 12 | Exactly five columns; the row is never read back; error codes mapped; error text not passed on |
| `tests/unit/components/delivery-ui.test.tsx` | 47 (was 29) | Enabled button, receipt for each outcome, problem notices, no "confirmed" wording |

`npm test`: 12 files, 540 tests, all passing.

The new tests were checked by breaking the code in five ways: reading the row back, sending a calculated column, reporting success after a failed save, storing invalid requests, and returning the customer's name. Between 1 and 18 tests failed each time, and the files were restored.

### Real browser, real database

A throwaway script drove headless Chrome against a production build (`next build`, `next start`) connected to the hosted project. It is not in the repository.

| Check | Result |
|---|---|
| Empty form | Blocked by the browser; nothing posted |
| Eligible, below minimum, custom quote, unsupported ZIP | Receipt with the wording from the brief; each says it is not a delivery confirmation or does not qualify yet |
| While sending | Button disabled, "Sending your request…" |
| After sending | Form replaced by the receipt; focus moved to it; no name, phone or mileage shown |
| Phone number the browser accepts but the server refuses | Not sent; message under the field; typed values kept |
| Forged extra field `outcome` added to the form | Refused |
| Double click on send | One request posted, one row stored |
| Connection dropped | "We could not confirm that your request was sent…" |
| Database unreachable; key not configured (two extra servers) | "We could not send your request. Nothing was saved…"; no receipt |
| Receipt at 320, 375 and 1440 pixels wide | No horizontal overflow |
| Console | No errors or warnings |

25 checks passed on the main run and 4 on each of the two failure runs.

The stored rows were then read back by a temporary staff user: 7 rows for the run, one per accepted request, each with the outcome, distance, zone, fee and minimums from the brief and the phone stored as `+13525550100`. Nothing was stored for the refused, offline or failed submissions.

### Other checks

| Check | Result |
|---|---|
| Server logs after the failure runs | One line each: a reason and an error code. No name or phone number |
| Client bundle | No API key, no project URL, no Supabase client, no phone library |
| `sb_secret_` text in the server build | Present twice: supabase-js's own prefix check. No key value |

### Regression checks

| Command | Result |
|---|---|
| `npm ci` | Passed: lockfile unchanged |
| `npm test` | Passed: 12 files, 540 tests |
| `npm run test:database` | Passed: 4 files, 154 tests (PGlite) |
| `npm run lint` | Passed, no findings |
| `npm run typecheck` | Passed |
| `npm run build` | Passed; the page is still prerendered as static |
| `git diff --check` | No whitespace errors |
| `npm ls` | Clean |

### Not verified

- No-JavaScript submission. The form's fields are controlled by React, so without JavaScript a rejected request would lose the typed values.
- Real phones, Safari, Firefox and screen readers (still Q4).
- Behaviour under load. There is no rate limiting or duplicate detection across page loads.
- Deployment. The app has only been run locally.

## History of failures

- Stage 3: the first `npm install` failed with a network reset and passed on re-run.
- Stage 3: the first `npm run build` failed because the scaffold downloaded fonts from Google. Fixed by using a system font stack.
- Stage 9: both API keys were pasted into the assistant conversation by mistake. They were not written to any file by the assistant; rotation of the secret key was recommended.
- Stage 9: the keys were first typed into `.env.local` by hand, which put the secret key in the app's file. It was removed and stored in `.env.admin.local` instead.
- Stage 9: `supabase db push` could not run locally because the network blocks PostgreSQL ports. Moved to GitHub Actions.
- Stage 10: the first browser run found that a fast double click sent the request twice and stored two rows. Fixed with a submit guard; the re-run stored one.
- Stage 10: one new unit test failed because its pattern matched a CSS class name instead of the `disabled` attribute. The test was corrected.
- Stage 10: a class-name typo in `text-field.tsx` (a missing space, present since Stage 6) merged two classes, so the normal field border colour and placeholder colour were not applied. Fixed.
- Stage 9: three workflow runs failed before the first success: one because the repository secrets were not yet set, two because the Supabase access token lacked the `project_admin_read` permission needed to link. Fixed by connecting with a database URL, which needs no access token.

## Known issues

- npm reports `eslint@9.39.5` as no longer supported. See decision E2 in the decision log.
- `main` and `feat/hay-delivery-request` are on GitHub, with pull request #1 open from the feature branch into `main`.
- The GitHub repository secret `SUPABASE_ACCESS_TOKEN` is no longer used and can be deleted.
- Synthetic rows from the Stage 10 browser checks (names starting `APP TEST`) stay in the hosted table until deleted in the SQL Editor.
- The same request can be sent again after "Start another request" or a reload; nothing detects duplicates.
