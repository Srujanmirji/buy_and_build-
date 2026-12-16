import { Suspense, lazy } from 'react';
import { useLoaderData } from 'react-router';
import { RequireAuth } from './guards/RequireAuth';
import { HomePage, type loader } from '../features/home/routes/HomePage';
import { LoadingFallback } from '../shared/components/LoadingFallback';
import { useIsHydrated } from '../shared/hooks/use-is-hydrated';

export { headers, loader, meta } from '../features/home/routes/HomePage';
// On the admin host the console's tabs are `/?tab=…`: no server round trip for those.
export { shouldRevalidateOnPathOnly as shouldRevalidate } from '../features/properties/use-listing-search';

// Lazy, so the console's code stays out of the marketplace home page's bundle.
const AdminPage = lazy(() => import('../features/admin/routes/AdminPage'));

function AdminHome() {
  if (!useIsHydrated()) return <LoadingFallback />;

  return (
    <RequireAuth role="admin">
      <Suspense fallback={<LoadingFallback />}>
        <AdminPage />
      </Suspense>
    </RequireAuth>
  );
}

/** `/`: the home page, or the admin console on its own host (shared/lib/admin-host.ts). */
export default function HomeRoute() {
  return useLoaderData<typeof loader>().isAdminHost ? <AdminHome /> : <HomePage />;
}
