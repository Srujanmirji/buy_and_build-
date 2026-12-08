const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/**
 * A laptop must not reach real customers' data by accident.
 *
 * On Railway every environment has its own database and bucket, so anything
 * goes there. Anywhere else, a database must be on this machine and no remote
 * bucket is used, unless ALLOW_REMOTE_DATA names that exact host or bucket —
 * a staging copy for a load test, say. Naming it is the point: production is
 * reached on purpose or not at all.
 */
export function assertLocalData(
  what: 'database' | 'bucket',
  name: string,
  env: Record<string, string | undefined> = process.env,
): void {
  if (env.RAILWAY_ENVIRONMENT) return;
  if (what === 'database' && LOCAL_HOSTS.has(name)) return;

  const allowed = (env.ALLOW_REMOTE_DATA ?? '').split(',').map((entry) => entry.trim());
  if (allowed.includes(name)) return;

  throw new Error(
    `Refusing to use the remote ${what} "${name}" from outside Railway. ` +
      'Use a local Postgres and FILE_STORAGE=disk (see README "Getting started"), ' +
      `or set ALLOW_REMOTE_DATA=${name} if you mean to reach it.`,
  );
}
