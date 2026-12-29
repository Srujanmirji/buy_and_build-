import type { ProviderStatusChange, UpdateProviderRequest } from '@buybuild/contracts/types';
import { zOwnProvider } from '@buybuild/contracts/schemas';
import { problemError } from './problem';
import { apiFetch } from './api-origin';

/**
 * The provider listings the signed-in account owns. Two features need it —
 * services, for the listing form and the workspace, and account, for the
 * business dashboard — so it lives here rather than in either of them.
 */
export async function myBusinesses() {
  const response = await apiFetch('/v1/providers/mine', { credentials: 'include' });
  const json: unknown = await response.json();
  if (!response.ok) throw problemError(response, json, 'Could not load your businesses.');
  return zOwnProvider.array().parse(json);
}

/** The owner edits a business. Only the fields given change; the trade never does. */
export async function updateBusiness(listingCode: string, changes: UpdateProviderRequest) {
  const response = await apiFetch(`/v1/providers/mine/${encodeURIComponent(listingCode)}`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(changes),
  });
  const json: unknown = await response.json();
  if (!response.ok) throw problemError(response, json, 'Could not save your changes.');
  return zOwnProvider.parse(json);
}

/** Pause, resume, unlist, or send a business our team paused back for review. */
export async function changeBusinessStatus(
  listingCode: string,
  action: ProviderStatusChange['action'],
) {
  const response = await apiFetch(`/v1/providers/mine/${encodeURIComponent(listingCode)}/status`, {
    method: 'PATCH',
    credentials: 'include',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ action }),
  });
  const json: unknown = await response.json();
  if (!response.ok) throw problemError(response, json, 'Could not change your business.');
  return zOwnProvider.parse(json);
}
