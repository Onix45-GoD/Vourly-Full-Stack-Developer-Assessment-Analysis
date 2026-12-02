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
| 5 | Next stage. Planned scope: server-side validation and unit tests | Not started |
| Later | Database migration, staff user, integration tests | Not started |
| Later | Server Action and form | Not started |
| Later | Mobile and accessibility pass | Not started |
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

## History of failures

- Stage 3: the first `npm install` failed with a network reset and passed on re-run.
- Stage 3: the first `npm run build` failed because the scaffold downloaded fonts from Google. Fixed by using a system font stack.

## Known issues

- npm reports `eslint@9.39.5` as no longer supported. See decision E2 in the decision log.
- Nothing has been pushed to GitHub.
