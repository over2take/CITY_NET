import { defineConfig } from '@playwright/test';
import base from './playwright.config';

if (process.env.E2E_BUILT === '1') throw Error('City measurements need the Vite development modules.');

export default defineConfig({
  ...base,
  testDir: '.',
  testMatch: 'city-benchmark.spec.ts',
  timeout: 600_000,
  use: { ...base.use, viewport: { width: 640, height: 480 }, trace: 'off' },
});
