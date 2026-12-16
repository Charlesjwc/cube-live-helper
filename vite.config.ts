import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

// Vite runs the local web server (npm start) and bundles the app.
// Web Bluetooth only works on https or on localhost, so we always serve on localhost.
export default defineConfig({
  plugins: [react()],
  server: { host: 'localhost', port: 5173 },
  preview: { host: 'localhost', port: 5173 },
  worker: { format: 'es' },
  test: { environment: 'node' },
});
