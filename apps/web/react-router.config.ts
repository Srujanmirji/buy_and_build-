import type { Config } from '@react-router/dev/config';
import { vercelPreset } from '@vercel/react-router/vite';

/**
 * The app renders on the server.
 *
 * Until now `/properties` arrived as an empty shell: fetched raw, the page
 * carried no listing text at all, so a crawler saw nothing and every locality
 * page we plan to build would have been invisible. Framework mode renders each
 * route on the server and hydrates it in the browser.
 *
 * `appDirectory: 'src'` keeps every existing file where it is — the framework's
 * default is `app/`, which in this repo is the Expo mobile app.
 */
export default {
  appDirectory: 'src',
  ssr: true,
  // The preset reshapes the server build into Vercel's bundle layout, which
  // `react-router-serve` cannot start. Vercel sets VERCEL during its builds;
  // anywhere else (Railway) the build is the plain `build/server/index.js`.
  presets: process.env.VERCEL ? [vercelPreset()] : [],
} satisfies Config;
