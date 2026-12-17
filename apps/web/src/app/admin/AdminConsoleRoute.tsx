import { AdminPage } from '../../features/admin/routes/AdminPage';
import { ServiceWorkspacePage } from '../../features/services/routes/ServiceWorkspacePage';

/**
 * App-shell composition for the Operations Console.
 *
 * `features/admin` and `features/services` stay isolated from one another; this
 * route in `app/` composes `ServiceWorkspacePage` inside the Admin Console shell
 * so staff manage service operations without leaving the sidebar.
 */
export default function AdminConsoleRoute() {
  return <AdminPage servicesPanel={<ServiceWorkspacePage admin />} />;
}
