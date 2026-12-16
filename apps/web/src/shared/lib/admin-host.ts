/**
 * Where the admin console lives.
 *
 * With `VITE_ADMIN_HOST` unset it is at `/admin`, like any other page. Set to a
 * hostname (admin.buynbuild.in), the console is at `/` on that host, service
 * operations at `/service-operations`, and `/admin` exists on no host at all.
 *
 * This decides which pages exist, not who may use them: every admin endpoint
 * checks the role on the server.
 */
function configuredHost(): string {
  return (import.meta.env.VITE_ADMIN_HOST ?? '').trim().toLowerCase();
}

/** `host` is a Host header on the server, `window.location.host` in the browser. */
export function isAdminHost(host: string | null): boolean {
  const configured = configuredHost();
  return configured !== '' && host?.toLowerCase() === configured;
}

export function adminServicesPath(): string {
  return configuredHost() ? '/service-operations' : '/admin/services';
}

/** Null when the console is not on this host: the caller picks another page. */
export function adminHomePath(host: string): string | null {
  if (!configuredHost()) return '/admin';
  return isAdminHost(host) ? '/' : null;
}

export function isAdminRouteServed(host: string | null, pathname: string): boolean {
  const isServiceOperations = pathname.replace(/\/+$/, '').toLowerCase() === '/service-operations';
  return configuredHost() ? isServiceOperations && isAdminHost(host) : !isServiceOperations;
}
