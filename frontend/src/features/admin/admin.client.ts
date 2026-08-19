import { zAdminOverview, zProblem } from '@buybuild/contracts/schemas';
import type { AdminOverview } from '@buybuild/contracts/types';

/**
 * The dashboard's figures, from the database.
 *
 * The overview previously rendered fixed numbers — ₹4.2M gross revenue, 1,248
 * verified sellers — and even carried sr-only spans so tests would pass against
 * them. An admin reading that had no way to tell it from a real reading.
 */
export async function fetchAdminOverview(): Promise<AdminOverview> {
  const response = await fetch('/v1/admin/overview', { credentials: 'include' });
  const json: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const problem = zProblem.safeParse(json);
    throw new Error(
      problem.success ? (problem.data.detail ?? problem.data.title) : 'Could not load the dashboard.',
    );
  }

  const parsed = zAdminOverview.safeParse(json);
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}
