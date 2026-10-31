import { defineConfig } from '@playwright/test';

// Desktop e2e launches the built Electron app against a seeded private profile.
// `npm run test:e2e` builds the engine stage and the desktop bundle first.
export default defineConfig({
  testDir: 'tests/e2e',
  testMatch: '**/*.test.ts',
  timeout: 180_000,
  workers: 1,
  fullyParallel: false,
  reporter: 'list',
});
