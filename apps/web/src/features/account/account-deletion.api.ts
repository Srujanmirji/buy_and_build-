import { zAccountDeletionCheck } from '@buybuild/contracts/schemas';
import type { AccountDeletionCheck, DeleteAccountRequest } from '@buybuild/contracts/types';

import { problemError } from '../../shared/api/problem';
import { apiFetch } from '../../shared/api/api-origin';

/** Whether this account can be deleted now, asked before any code is texted. */
export async function fetchDeletionCheck(): Promise<AccountDeletionCheck> {
  const response = await apiFetch('/v1/auth/me/deletion', { credentials: 'include' });
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) throw problemError(response, json, 'Could not check your account.');

  const parsed = zAccountDeletionCheck.safeParse(json);
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

/** Deletes the signed-in account, confirmed by a code texted to its number. */
export async function deleteAccount(proof: { phone: string; code: string }): Promise<void> {
  const body: DeleteAccountRequest = proof;
  const response = await apiFetch('/v1/auth/me/delete', {
    body: JSON.stringify(body),
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    method: 'POST',
  });
  if (!response.ok) {
    const json: unknown = await response.json().catch(() => null);
    throw problemError(response, json, 'Could not delete your account. Please try again.');
  }
}
