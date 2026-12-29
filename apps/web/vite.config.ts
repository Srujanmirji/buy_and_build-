import { defineConfig } from 'vite';
import { reactRouter } from '@react-router/dev/vite';
import react from '@vitejs/plugin-react';
import path from 'node:path';

/**
 * The React Router plugin owns the document, the routes and the server build,
 * so it replaces both index.html and @vitejs/plugin-react — it sets up the
 * React transform itself.
 *
 * Vitest cannot run alongside it (it wants a route module graph, and a test
 * file is not one), so under VITEST the plain React plugin is used instead and
 * component tests carry on untouched.
 *
 * Env files are read from this folder, the Vite default: `pnpm env:pull`
 * writes the web's settings from Doppler to apps/web/.env.
 */
// The commit Railway builds, which crash reports name. Railway sets it itself.
const commit = process.env.RAILWAY_GIT_COMMIT_SHA;
if (commit) process.env.VITE_WEB_VERSION ??= commit.slice(0, 12);

export default defineConfig({
  plugins: process.env.VITEST ? [react()] : [reactRouter()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
  server: {
    port: 3000,
    // Dev only: the browser's own calls to /v1. Server-side loaders read
    // API_ORIGIN too (src/shared/api/api-origin.ts), so both go to the same
    // API: a local one on 4000 by default, or another when 4000 is taken.
    proxy: {
      '/v1': { target: process.env.API_ORIGIN ?? 'http://localhost:4000', changeOrigin: true },
    },
  },
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: './src/test/setup.ts',
    // e2e/ is Playwright's, run by `pnpm test:e2e`.
    include: ['src/**/*.test.{ts,tsx}'],
    css: true,
  },
});
