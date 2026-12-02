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
| 7 | Database schema and delivery calculation trigger | Done, approved. Not yet applied to Supabase |
| 8 | Row level security, grants and the local database test suite | Done, awaiting approval. Not yet applied to Supabase |
| 9 | Supabase project setup and live database verification | Not started |
| Later (Stage 10) | Server Action and request submission | Not started |
| Later | Final documentation and pull request | Not started |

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

## History of failures

- Stage 3: the first `npm install` failed with a network reset and passed on re-run.
- Stage 3: the first `npm run build` failed because the scaffold downloaded fonts from Google. Fixed by using a system font stack.

## Known issues

- npm reports `eslint@9.39.5` as no longer supported. See decision E2 in the decision log.
- Nothing has been pushed to GitHub.
