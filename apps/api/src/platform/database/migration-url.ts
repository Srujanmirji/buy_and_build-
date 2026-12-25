/**
 * The database URL migrations connect with. An ALTER TABLE that waits for a lock
 * makes every later query on that table wait behind it, so it gives up after a
 * few seconds instead: the deploy fails and the old version keeps serving.
 */
const LOCK_TIMEOUT = '-c lock_timeout=5s';

export function withLockTimeout(databaseUrl: string): string {
  const url = new URL(databaseUrl);
  const options = url.searchParams.get('options');
  url.searchParams.set('options', [options, LOCK_TIMEOUT].filter(Boolean).join(' '));
  return url.toString();
}
