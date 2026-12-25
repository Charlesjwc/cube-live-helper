import { defineConfig } from '@playwright/test';

// The automatic browser test (npm run test:e2e). It starts the dev server and drives the page
// with the simulated cube (/?demo), so no Bluetooth is needed. First run on a new computer:
// `npx playwright install chromium` downloads the browser it uses.
export default defineConfig({
  testDir: 'e2e',
  timeout: 120_000,
  // One dot per test; failures are still printed in full.
  reporter: 'dot',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'off',
    // Use an already installed Chromium instead of Playwright's own, if one is given.
    launchOptions: process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : undefined,
  },
  webServer: {
    // Errors only: Vite's harmless note about cubing.js's search worker would repeat for every test.
    command: 'npm run dev -- --logLevel error',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
  },
});
