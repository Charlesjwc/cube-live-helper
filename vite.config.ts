import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Vite runs the local web server (npm start) and bundles the app.
// Web Bluetooth only works on https or on localhost, so we always serve on localhost.
export default defineConfig({
  plugins: [react()],
  server: { host: 'localhost', port: 5173 },
  preview: { host: 'localhost', port: 5173 },
  worker: { format: 'es' },
  test: {
    environment: 'node',
    // Unit tests only; the browser test in e2e/ runs with Playwright (npm run test:e2e).
    include: ['src/**/*.test.ts'],
    // The Bluetooth libraries import an old-style (CommonJS) package that Node can't load
    // directly in tests, so Vite converts them the same way it does for the page.
    server: { deps: { inline: ['gan-web-bluetooth', 'smartcube-web-bluetooth'] } },
  },
});
