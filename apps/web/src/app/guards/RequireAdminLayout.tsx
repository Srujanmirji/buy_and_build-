import { Outlet } from 'react-router';
import type { LoaderFunctionArgs } from 'react-router';
import { LoadingFallback } from '../../shared/components/LoadingFallback';
import { RequireAuth } from './RequireAuth';
import { StaffSessionWatch } from './StaffSessionWatch';
import { useIsHydrated } from '../../shared/hooks/use-is-hydrated';
import { isAdminRouteServed } from '../../shared/lib/admin-host';

/** Once the console has its own host, these paths are a plain 404. */
export function loader({ request }: LoaderFunctionArgs) {
  if (!isAdminRouteServed(request.headers.get('host'), new URL(request.url).pathname)) {
    throw new Response('Not found', { status: 404 });
  }
  return null;
}

// The console keeps its tab, search and page in the query string; none of that
// changes what the loader answers, so none of it should wait for the server.
export { shouldRevalidateOnPathOnly as shouldRevalidate } from '../../shared/lib/revalidate';
export { RouteErrorBoundary as ErrorBoundary } from '../../shared/components/RouteErrorBoundary';

/**
 * The admin console's routes. Same reasoning as RequireAuthLayout, with the
 * role checked as well — and, as that guard's own comment says, this hides UI
 * and does not protect data: every admin endpoint re-checks the role.
 */
export default function RequireAdminLayout() {
  const isHydrated = useIsHydrated();

  if (!isHydrated) return <LoadingFallback />;

  return (
    <RequireAuth role="admin">
      <StaffSessionWatch />
      <Outlet />
    </RequireAuth>
  );
}
