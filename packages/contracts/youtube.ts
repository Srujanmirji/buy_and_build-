const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const WATCH_HOSTS = new Set(['www.youtube.com', 'youtube.com', 'm.youtube.com']);

/**
 * A YouTube link as https://www.youtube.com/watch?v=ID, or null when it is
 * not one of the shapes we accept: youtube.com/watch?v=ID (www., m. or bare),
 * youtu.be/ID or www.youtube.com/shorts/ID, over http or https. The form
 * checks with it as the owner types; the API stores what it returns.
 */
export function normaliseYouTubeUrl(input: string): string | null {
  let url: URL;
  try {
    url = new URL(input.trim());
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.username || url.password || url.port) return null;

  const host = url.hostname.toLowerCase();
  let id: string | null = null;
  if (WATCH_HOSTS.has(host) && url.pathname === '/watch') id = url.searchParams.get('v');
  else if (host === 'youtu.be') id = url.pathname.slice(1);
  else if (host === 'www.youtube.com' && url.pathname.startsWith('/shorts/')) {
    id = url.pathname.slice('/shorts/'.length);
  }

  return id !== null && YOUTUBE_ID.test(id) ? `https://www.youtube.com/watch?v=${id}` : null;
}
