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
