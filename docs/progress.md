# Progress

## Stages

| Stage | Scope | Status |
|---|---|---|
| 0 | Workspace prepared | Done |
| 1 | Requirements analysis | Done, approved |
| 2 | Technical architecture | Done, approved |
| 3 | Project initialisation and Git workflow | Done, awaiting approval |
| Later | Delivery rules and unit tests | Not started |
| Later | Validation and unit tests | Not started |
| Later | Database migration, staff user, integration tests | Not started |
| Later | Server Action and form | Not started |
| Later | Mobile and accessibility pass | Not started |
| Later | Final documentation and pull request | Not started |

## Stage 3 results

Installed versions:

| Tool or package | Version |
|---|---|
| Node.js | 25.9.0 |
| npm | 11.12.1 |
| Git | 2.47.1 (Windows) |
| next | 16.4.6 |
| react, react-dom | 19.3.0 |
| typescript | 5.9.3 |
| tailwindcss | 4.3.3 |
| eslint | 9.39.5 |
| eslint-config-next | 16.4.6 |
| vitest | 4.1.12 |
| libphonenumber-js | 1.13.17 |

Verification, run on the feature branch:

| Command | Result |
|---|---|
| `npm install` | Passed on re-run: 398 packages, 0 vulnerabilities. The first attempt failed with a network reset. |
| `npm run lint` | Passed, no findings |
| `npm run typecheck` | Passed |
| `npm run build` | Passed after removing the Google font download; first attempt failed |
| `npm test` | Passed: 1 file, 3 tests |
| `npm run test:integration` | Exits 1 with "No test files found". Expected until the database stage. |

## Known issues

- Node.js 25.9.0 is a non-LTS release. Next.js requires 20.9 or later, and everything ran, but an LTS release is the safer choice for reviewers.
- npm reports `eslint@9.39.5` as no longer supported. It is the version the Next.js scaffold selects.
- `npm ls` lists two extraneous optional packages (`@emnapi/runtime`, `@img/sharp-wasm32`). They are not used.
- Nothing has been pushed to GitHub.
