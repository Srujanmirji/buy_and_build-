import { zIdentityVerification } from '@buybuild/contracts/schemas';
import type { IdentityVerification } from '@buybuild/contracts/types';
import { problemFrom } from './problem';
import { apiFetch } from './api-origin';

/** Whether the signed-in user has verified their ID with DigiLocker, and can start to. */
export async function fetchIdentityVerification(): Promise<IdentityVerification> {
  const response = await apiFetch('/v1/auth/verification', { credentials: 'include' });

  if (!response.ok) throw await problemFrom(response, 'Could not check your verification.');

  const parsed = zIdentityVerification.safeParse(await response.json());
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}
