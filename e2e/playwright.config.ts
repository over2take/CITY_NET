import { defineConfig } from '@playwright/test';
import os from 'os';
import path from 'path';

// The browser journeys (4l; plan row 4l browser-journey): the real backend and the real frontend,
// driven in one headless browser. Each run starts both on ports of their own (5055, 5174), so a dev
// setup already on 5000 and 5173 is never touched, with a database made fresh for the run in the
// system's temp folder and a GM account that exists only there. Secure Mode is on, as at a real
// table: everyone signs in.
//
// CI runs it on every pull request (.github/workflows/ci.yml), with Playwright's own Chromium, in twelve
// parts on twelve machines (parts.js, shared out by time), each still one test at a time. On a
// developer's machine it runs only when asked (cd e2e && npm test), with the Chrome already
// installed there, so nothing large is downloaded.

export const BACKEND_PORT = 5055;
const FRONTEND_PORT = 5174;

// The frontend built once and served whole (E2E_BUILT=1; CI sets it), rather than by the dev server: the dev server
// sends the app as some 390 separate files, which every new browser context fetches afresh (5.5 s a sign-in on a
// desktop, several times that on CI, and most journeys open two). Built into a folder of the run's own, so a build
// the developer made is never touched; `vite preview` keeps the dev server's proxy to the test backend.
const BUILT = process.env.E2E_BUILT === '1';
const BUILT_DIR = path.join(__dirname, '.built');

/** The throwaway GM: this database only. The tests sign in with it. */
export const GM = { username: 'e2e_gm', password: 'e2e-only-password' };

// Named once, by the run itself: the test workers read this file too, and must not make another.
process.env.E2E_DATABASE ||= path.join(os.tmpdir(), `citynet-e2e-${Date.now()}.db`);
const database = process.env.E2E_DATABASE;
// The run's own uploads (2026-12-07): the backend keeps what the journeys upload here, never in backend/uploads, the
// developer's own (battle maps, portraits and tracks had been left there). Cleared by the next run, as the database is.
process.env.E2E_UPLOADS ||= path.join(os.tmpdir(), `citynet-e2e-uploads-${Date.now()}`);
const uploads = process.env.E2E_UPLOADS;

export default defineConfig({
  testDir: './tests',
  globalSetup: './cleanup.ts',
  // One browser, one test at a time: the journeys share one database and one game.
  workers: 1,
  fullyParallel: false,
  retries: process.env.CI ? 1 : 0,
  // Two minutes: CI runs about four times slower than a desktop, and tests of 15 s here took past
  // one minute there (builder-dice, the bell, the journey, the clicks sweep; 2026-10-24 to 10-27).
  timeout: 120_000,
  // A whole CI part, at most 16 minutes (8n4; parts took 4 to 12 by 2026-11-22, with E2E_BUILT and skipBoot): a hung run
  // then fails, with its report kept, before the run step's own 18-minute limit (ci.yml) stops it with none. It was 25,
  // and on 2026-11-22 a part sat silent for 28 minutes on a frozen runner until it was cancelled. No limit on a developer's
  // machine, where the whole suite takes about 27 minutes.
  globalTimeout: process.env.CI ? 16 * 60_000 : 0,
  // On CI also a JSON report, which timings.js turns into the slowest ten on the run's summary page and a file of every
  // test's time (8n4).
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }], ['json', { outputFile: 'results/report.json' }]] : 'list',
  use: {
    baseURL: `http://127.0.0.1:${FRONTEND_PORT}`,
    viewport: { width: 1366, height: 820 },
    // The Chrome installed on a developer's machine; Playwright's own Chromium in CI, or with
    // E2E_CHROMIUM=1 where there is no Chrome (npx playwright install chromium first).
    ...(process.env.CI || process.env.E2E_CHROMIUM ? {} : { channel: 'chrome' }),
    headless: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command: 'node server.js',
      cwd: path.join(__dirname, '..', 'backend'),
      url: `http://127.0.0.1:${BACKEND_PORT}/api/version`,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        PORT: String(BACKEND_PORT),
        DB_PATH: database,
        UPLOADS_DIR: uploads,
        JWT_SECRET: 'e2e-secret-not-for-anything-else',
        ADMIN_USER: GM.username,
        ADMIN_PASS: GM.password,
        SECURE_MODE: 'true',
      },
    },
    {
      command: BUILT
        ? `npx vite build --outDir "${BUILT_DIR}" --emptyOutDir && npx vite preview --outDir "${BUILT_DIR}" --port ${FRONTEND_PORT} --strictPort --host 127.0.0.1`
        : `npx vite --port ${FRONTEND_PORT} --strictPort --host 127.0.0.1`,
      cwd: path.join(__dirname, '..', 'frontend'),
      url: `http://127.0.0.1:${FRONTEND_PORT}`,
      reuseExistingServer: false,
      // The build first, when built: a few minutes on CI.
      timeout: BUILT ? 600_000 : 120_000,
      env: { API_TARGET: `http://127.0.0.1:${BACKEND_PORT}` },
    },
  ],
});
