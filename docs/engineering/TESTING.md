# Buy & Build — Testing

## What there is, and how to run it

Commands run from the repository root. Node is the version in `.nvmrc`.
"CI job" is a job in `.github/workflows/ci.yml`; all of them must pass before a
merge.

| Tests                                       | Command                                                                                                                                                 | Needs                                                                                                               | CI job                                  |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------- |
| API (Node test runner, not Vitest)          | `pnpm --filter @buybuild/backend test`. One file: `cd apps/api && node ../../node_modules/tsx/dist/cli.mjs --no-wasm-code-gc --test src/path/x.test.ts` | Nothing: PGlite runs in the test process. Files named `*.locks.test.ts` skip.                                       | Backend tests (3 shards)                |
| Database rules                              | `cd apps/api && node test/schema.test.mjs` (part of the API command above)                                                                              | Nothing                                                                                                             | Backend tests, shard 1                  |
| Simultaneous writes (row locks)             | `cd apps/api && TEST_DATABASE_URL=postgres://localhost:5432/postgres pnpm exec tsx --test 'src/**/*.locks.test.ts'`                                     | A local Postgres and `TEST_DATABASE_URL`. Without it every test in these files is skipped and the run still passes. | Backend lock tests                      |
| Website (Vitest, jsdom)                     | `pnpm --filter @buybuild/frontend test`                                                                                                                 | Nothing                                                                                                             | Typecheck, lint, web tests, build       |
| Phone app and utilities (Node test runner)  | `pnpm --filter @buybuild/app test` and `pnpm --filter @buybuild/utils test`                                                                             | Nothing                                                                                                             | Typecheck, lint, web tests, build       |
| Repository scripts                          | `node --test scripts/*.test.mjs`                                                                                                                        | Nothing                                                                                                             | Typecheck, lint, web tests, build       |
| Browser, ordering on (Playwright)           | `cd apps/web && pnpm test:e2e`                                                                                                                          | A local Postgres, free ports 3100 and 4100, and `pnpm exec playwright install chromium` once. See below.            | Web end-to-end (ordering on)            |
| Browser, as the site launches               | `cd apps/web && LAUNCH_CONFIG=1 pnpm test:e2e`                                                                                                          | The same                                                                                                            | Web end-to-end (launch settings)        |
| Live sign-in check, against a stand-in site | `node --test scripts/check-sign-in.browser-test.mjs`                                                                                                    | Chromium                                                                                                            | Web end-to-end                          |
| New migrations over the last release's rows | `node scripts/check-migrations-on-data.mjs <previous-release-dir>`                                                                                      | A local Postgres; the script's header says how                                                                      | Migrations against the previous release |

`pnpm test` runs the `test` script of every package through Turborepo. It does
not run the browser tests, and it never runs the lock tests: Turborepo does not
pass `TEST_DATABASE_URL` on to them. Run them with their own command.

## Browser tests

`apps/web/playwright.config.ts` starts the API and a production build of the
website itself. `apps/api/scripts/e2e-database.mjs` drops and rebuilds a
database called `bb_e2e` and seeds it; it refuses any server that is not this
machine. No `.env` file is read and nothing outside this machine is called:
under `AUTH_DEV_BYPASS` nothing is texted and the sign-in code is `123456`.

Only one run at a time on a machine: every run uses the same ports and database.

| Variable           | What it does                                                                                                                                                   |
| ------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `E2E_DATABASE_URL` | The Postgres server to build `bb_e2e` on. Default `postgres://localhost:5432/postgres`.                                                                        |
| `LAUNCH_CONFIG=1`  | Turns online ordering off on the website and the server, as the live site has it. `e2e/launch.spec.ts` runs only then; `e2e/checkout.spec.ts` only without it. |
| `E2E_WEBKIT=1`     | Adds the iPhone project (WebKit). Run `pnpm exec playwright install webkit` first. CI does not set this yet.                                                   |

Projects: `chromium` (desktop) runs every file except `phone.spec.ts`.
`phone-chrome` (and `phone-webkit`) run only the files ending `phone.spec.ts`.
`phone.spec.ts` covers sign-in, search, reveal and enquiry, and, in Chrome, a
colour-contrast check of the home, search, listing and sign-in pages.

`speed-phone.spec.ts` is the speed budget, measured in Chrome on the home,
property search and one property page: largest contentful paint, layout shift
and the JavaScript and CSS downloaded. Its limits are `LIMITS` at the top of the
file. It also prints the longest task while scrolling search, which never fails
the run.

## Checks by a person

Automated tests cannot hear a screen reader or show what Safari and Firefox
draw. Before launch, one person does sign-in, reveal and enquiry with each of
these and writes down the result here. An empty row means it has not been done.

| Check                   | Date | Who | Device and version | Result |
| ----------------------- | ---- | --- | ------------------ | ------ |
| VoiceOver, iPhone       |      |     |                    |        |
| TalkBack, Android phone |      |     |                    |        |
| Safari, by hand         |      |     |                    |        |
| Firefox, by hand        |      |     |                    |        |

## Writing tests

- Test **behavior**, not implementation details.
- No superficial snapshot-only testing.
- Validate accessibility landmarks, ARIA roles, and screen-reader status live-regions.
- Ensure zero unhandled console errors or missing prop errors during test runs.
- Website tests use React Testing Library with `@testing-library/jest-dom`.
- A browser test signs in its own phone number, one that no other file uses.
