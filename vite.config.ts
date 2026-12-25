import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Vite runs the local web server (npm start) and bundles the app.
// Web Bluetooth only works on https or on localhost, so we always serve on localhost.
// The browser keeps solves per address, so a taken port is an error (strictPort) instead of
// opening the app at another address, where the history would look empty.
export default defineConfig({
  plugins: [react()],
  server: { host: 'localhost', port: 5173, strictPort: true },
  preview: { host: 'localhost', port: 5173, strictPort: true },
  worker: { format: 'es' },
  test: {
    environment: 'node',
    // Unit tests only; the browser test in e2e/ runs with Playwright (npm run test:e2e).
    include: ['src/**/*.test.ts'],
    // The Bluetooth library imports an old-style (CommonJS) package that Node can't load
    // directly in tests, so Vite converts them the same way it does for the page.
    server: { deps: { inline: ['smartcube-web-bluetooth'] } },
  },
});
