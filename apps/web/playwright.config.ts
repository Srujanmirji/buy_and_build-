import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests: a real browser against a real API and a real Postgres.
 *
 * Both servers are started here, on ports of their own (3100 and 4100) so a
 * running dev setup is never touched. The API gets a database made for the run
 * (E2E_DATABASE_URL names the server; `bb_e2e` is dropped and rebuilt on it)
 * and runs with AUTH_DEV_BYPASS, which only works outside production. It is
 * started without `--env-file`, so apps/api/.env and its keys are never read.
 */
/**
 * LAUNCH_CONFIG=1 runs the site as it launches: materials take enquiries and
 * nothing can be ordered, both on the website and on the server. Without it the
 * ordering code runs, so e2e/checkout.spec.ts keeps the cart working for when
 * delivery starts. CI runs without it.
 */
const IS_LAUNCH_CONFIG = process.env.LAUNCH_CONFIG === '1';
const MATERIALS_ORDERING = IS_LAUNCH_CONFIG ? 'false' : 'true';
const API_PORT = 4100;
const WEB_PORT = 3100;
const ADMIN_DATABASE_URL = process.env.E2E_DATABASE_URL ?? 'postgres://localhost:5432/postgres';
const databaseUrl = new URL(ADMIN_DATABASE_URL);
databaseUrl.pathname = '/bb_e2e';
/**
 * e2e/phone.spec.ts runs on phone screens and the rest on a desktop. The iPhone
 * project needs WebKit, which `playwright install chromium` does not fetch, so
 * it runs where E2E_WEBKIT=1 says WebKit is installed.
 */
const PHONE_SPEC = /phone\.spec\.ts/;
const IPHONE =
  process.env.E2E_WEBKIT === '1'
    ? [{ name: 'phone-webkit', use: { ...devices['iPhone 15'] }, testMatch: PHONE_SPEC }]
    : [];

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'] }, testIgnore: PHONE_SPEC },
    { name: 'phone-chrome', use: { ...devices['Pixel 7'] }, testMatch: PHONE_SPEC },
    ...IPHONE,
  ],
  webServer: [
    {
      command:
        'node scripts/e2e-database.mjs && node ../../node_modules/tsx/dist/cli.mjs src/main.ts',
      cwd: '../api',
      url: `http://localhost:${API_PORT}/health`,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        E2E_DATABASE_URL: ADMIN_DATABASE_URL,
        DATABASE_URL: databaseUrl.toString(),
        AUTH_DEV_BYPASS: '1',
        NODE_ENV: 'development',
        PORT: String(API_PORT),
        STORAGE_ROOT: 'e2e-storage',
        LOG_LEVEL: 'warn',
        // A key for this run's throwaway database only: without one the API takes
        // no PAN, so no seller or agent can apply.
        IDENTITY_NUMBER_KEY: Buffer.alloc(32, 'e2e').toString('base64'),
        // The server's own ordering switch, matching the website's below.
        MATERIALS_ORDERING,
      },
    },
    {
      // A production build, served the way Railway serves it: the dev server
      // re-optimises dependencies on a cold start and breaks the first pages.
      command: `node ../../node_modules/@react-router/dev/bin.js build && node ../../node_modules/@react-router/serve/bin.js ./build/server/index.js`,
      url: `http://localhost:${WEB_PORT}/robots.txt`,
      reuseExistingServer: false,
      timeout: 240_000,
      env: {
        PORT: String(WEB_PORT),
        API_ORIGIN: `http://localhost:${API_PORT}`,
        // The widget itself is replaced in the tests (e2e/msg91.ts); these only
        // let the page get as far as loading it.
        VITE_MSG91_WIDGET_ID: 'e2e',
        VITE_MSG91_TOKEN_AUTH: 'e2e',
        VITE_GOOGLE_MAPS_API_KEY: '',
        // Materials take enquiries for now and the cart is hidden, but its code
        // is kept for when delivery starts; e2e/checkout.spec.ts keeps it working.
        VITE_MATERIALS_ORDERING: MATERIALS_ORDERING,
      },
    },
  ],
});
