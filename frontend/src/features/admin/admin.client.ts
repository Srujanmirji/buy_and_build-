import {
  zAdminOverview,
  zAuditEntry,
  zKycApplication,
  zProblem,
} from '@buybuild/contracts/schemas';
import type { AdminOverview, AuditEntry, KycApplication } from '@buybuild/contracts/types';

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


/** Applications waiting on a decision. PAN arrives already masked. */
export async function fetchKycQueue(): Promise<KycApplication[]> {
  const response = await fetch('/v1/admin/kyc-queue', { credentials: 'include' });
  const json: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const problem = zProblem.safeParse(json);
    throw new Error(
      problem.success ? (problem.data.detail ?? problem.data.title) : 'Could not load the queue.',
    );
  }

  if (!Array.isArray(json)) throw new Error('The server returned an unexpected response.');

  const applications: KycApplication[] = [];
  for (const entry of json) {
    const parsed = zKycApplication.safeParse(entry);
    if (!parsed.success) throw new Error('The server returned an unexpected response.');
    applications.push(parsed.data);
  }
  return applications;
}


/** What admins have done. Append-only server-side; this only reads it. */
export async function fetchAuditLog(): Promise<AuditEntry[]> {
  const response = await fetch('/v1/admin/audit-log', { credentials: 'include' });
  const json: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    const problem = zProblem.safeParse(json);
    throw new Error(
      problem.success ? (problem.data.detail ?? problem.data.title) : 'Could not load the audit log.',
    );
  }

  if (!Array.isArray(json)) throw new Error('The server returned an unexpected response.');

  const entries: AuditEntry[] = [];
  for (const entry of json) {
    const parsed = zAuditEntry.safeParse(entry);
    if (!parsed.success) throw new Error('The server returned an unexpected response.');
    entries.push(parsed.data);
  }
  return entries;
}
