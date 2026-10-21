import { zUserProfile } from '@buybuild/contracts/schemas';
import type { UpdateProfileRequest, UserProfile } from '@buybuild/contracts/types';
import { apiRequest, parsedWith } from '@/lib/api';

/** The signed-in account's own details — the server reads whose from the session. */
export function getProfile(): Promise<UserProfile> {
  return apiRequest('/v1/auth/me', parsedWith(zUserProfile), {
    fallbackError: 'Could not load your profile.',
  });
}

/** Changes only the fields sent. An email another account has is refused as EMAIL_TAKEN. */
export function updateProfile(patch: UpdateProfileRequest): Promise<UserProfile> {
  return apiRequest('/v1/auth/me', parsedWith(zUserProfile), {
    method: 'PATCH',
    body: patch,
    fallbackError: 'Could not save your profile.',
  });
}
