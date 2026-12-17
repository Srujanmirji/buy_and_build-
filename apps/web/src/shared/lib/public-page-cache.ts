/**
 * How long the edge may hold a public page.
 *
 * These pages are the same for every visitor, so the first one pays for the
 * render and the rest are served from Vercel's cache. `max-age=0` keeps the
 * visitor's own browser asking, so a listing edit is visible on reload;
 * `stale-while-revalidate` means the refresh happens behind a fast response
 * rather than in front of one.
 *
 * Ten minutes, not NoBroker's two hours: our listings are new enough that a
 * seller seeing their own change half an hour late would file it as a bug.
 */
export const PUBLIC_PAGE_CACHE = 'public, max-age=0, s-maxage=600, stale-while-revalidate=3600';

/** Seconds the edge serves a listing page fresh, and then stale while it refreshes. */
const LISTING_PAGE_EDGE_SECONDS = 60;
const LISTING_PAGE_STALE_SECONDS = 60;

/**
 * A listing's page, and every page that server-renders listing cards (search,
 * properties, a place). Nothing purges Vercel's edge when a listing is taken
 * down, paused, sold or deleted, so this bounds how long its title, price,
 * map pin and JSON-LD outlive that change: at most two minutes, not seventy.
 */
export const LISTING_PAGE_CACHE =
  `public, max-age=0, s-maxage=${LISTING_PAGE_EDGE_SECONDS}, stale-while-revalidate=${LISTING_PAGE_STALE_SECONDS}`;
