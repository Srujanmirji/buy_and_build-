import {
  zAdminOverview,
  zAuditEntry,
  zAdminLedger,
  zAdminUser,
  zSellerApplicationReview,
  zAdminPremium,
  zDeliveryArea,
  zKycApplication,
  zProblem,
} from '@buybuild/contracts/schemas';
import type {
  AdminLedger,
  AdminUser,
  SellerApplicationReview,
  AdminOverview,
  AdminPremium,
  AuditEntry,
  DeliveryArea,
  KycApplication,
} from '@buybuild/contracts/types';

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

/** Turns a failed response into the server's own words. */
async function problemFrom(response: Response, fallback: string): Promise<Error> {
  const parsed = zProblem.safeParse(await response.json().catch(() => null));
  return new Error(parsed.success ? (parsed.data.detail ?? parsed.data.title) : fallback);
}

export async function fetchDeliveryAreas(): Promise<DeliveryArea[]> {
  const response = await fetch('/v1/admin/delivery-areas', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load delivery areas.');

  const json: unknown = await response.json();
  if (!Array.isArray(json)) throw new Error('The server returned an unexpected response.');

  return json.map((area) => {
    const parsed = zDeliveryArea.safeParse(area);
    if (!parsed.success) throw new Error('The server returned an unexpected response.');
    return parsed.data;
  });
}

export async function setDeliveryArea(
  pincode: string,
  input: { baseFeePaise: number; freeAbovePaise: number | null; isServiceable: boolean },
): Promise<DeliveryArea> {
  const response = await fetch(`/v1/admin/delivery-areas/${pincode}`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not save this delivery area.');

  const parsed = zDeliveryArea.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export async function clearDeliveryArea(pincode: string): Promise<void> {
  const response = await fetch(`/v1/admin/delivery-areas/${pincode}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!response.ok) throw await problemFrom(response, 'Could not remove this delivery area.');
}

export async function fetchAdminPremium(): Promise<AdminPremium> {
  const response = await fetch('/v1/admin/premium', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load membership settings.');

  const parsed = zAdminPremium.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export async function saveAdminPremium(input: {
  isEnabled: boolean;
  pricePaise: number;
  freeTrialMonths: number;
}): Promise<AdminPremium> {
  const response = await fetch('/v1/admin/premium', {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) throw await problemFrom(response, 'Could not save membership settings.');

  const parsed = zAdminPremium.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export async function fetchAdminLedger(): Promise<AdminLedger> {
  const response = await fetch('/v1/admin/ledger', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load the ledger.');

  const parsed = zAdminLedger.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export async function fetchAdminUsers(filters: {
  q?: string;
  role?: string;
} = {}): Promise<AdminUser[]> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if (value !== undefined && value !== '') params.set(key, value);
  }

  const response = await fetch(`/v1/admin/users?${params}`, { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load accounts.');

  const json: unknown = await response.json();
  if (!Array.isArray(json)) throw new Error('The server returned an unexpected response.');

  return json.map((row) => {
    const parsed = zAdminUser.safeParse(row);
    if (!parsed.success) throw new Error('The server returned an unexpected response.');
    return parsed.data;
  });
}

export async function setUserDisabled(userId: string, isDisabled: boolean): Promise<void> {
  const response = await fetch(`/v1/admin/users/${userId}/disabled`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ isDisabled }),
  });

  if (!response.ok) throw await problemFrom(response, 'Could not change this account.');
}

export async function fetchSellerApplications(): Promise<SellerApplicationReview[]> {
  const response = await fetch('/v1/admin/seller-applications', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load seller applications.');

  const json: unknown = await response.json();
  if (!Array.isArray(json)) throw new Error('The server returned an unexpected response.');

  return json.map((row) => {
    const parsed = zSellerApplicationReview.safeParse(row);
    if (!parsed.success) throw new Error('The server returned an unexpected response.');
    return parsed.data;
  });
}

export async function reviewSellerApplication(
  id: string,
  decision: 'approved' | 'rejected' | 'more_info_required',
  feedback: string,
): Promise<void> {
  const response = await fetch(`/v1/admin/seller-applications/${id}/review`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ decision, feedback }),
  });

  if (!response.ok) throw await problemFrom(response, 'Could not record that decision.');
}
