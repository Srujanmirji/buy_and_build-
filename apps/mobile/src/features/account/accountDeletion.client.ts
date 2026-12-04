import { zAccountDeletionCheck } from '@buybuild/contracts/schemas';
import type { AccountDeletionCheck, DeleteAccountRequest } from '@buybuild/contracts/types';
import { apiRequest, parsedWith } from '@/lib/api';

/** Whether this account can be deleted now. Asked before any code is texted. */
export function getDeletionCheck(): Promise<AccountDeletionCheck> {
  return apiRequest('/v1/auth/me/deletion', parsedWith(zAccountDeletionCheck), {
    fallbackError: 'Could not check your account.',
  });
}

/**
 * Deletes the signed-in account. The app confirms with its own number and the
 * code texted to it (`phone` + `code`); in development only, the server's dev
 * bypass accepts `accessToken: 'dev:<phone>'`, as sign-in does.
 */
export async function deleteAccount(confirmation: DeleteAccountRequest): Promise<void> {
  await apiRequest('/v1/auth/me/delete', () => undefined, {
    method: 'POST',
    body: confirmation,
    fallbackError: 'Could not delete your account. Please try again.',
  });
}
