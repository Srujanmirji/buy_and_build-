import { problemFrom } from '../../shared/api/problem';
import { apiFetch } from '../../shared/api/api-origin';

/** Ends every other session of the signed-in account. This one stays. */
export async function signOutOtherDevices(): Promise<void> {
  const response = await apiFetch('/v1/auth/logout-others', {
    method: 'POST',
    credentials: 'include',
  });
  if (!response.ok)
    throw await problemFrom(response, 'Could not sign out your other devices. Please try again.');
}
