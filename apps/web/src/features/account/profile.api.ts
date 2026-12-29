import { problemError } from '../../shared/api/problem';
import { zUserProfile } from '@buybuild/contracts/schemas';
import type { UpdateProfileRequest, UserProfile } from '@buybuild/contracts/types';
import { apiFetch } from '../../shared/api/api-origin';

/**
 * The signed-in user's own record.
 *
 * The session cookie decides whose profile this is — no user id is ever sent,
 * because an id in the request is an id someone can change.
 */
async function request(path: string, init: RequestInit): Promise<UserProfile> {
  const response = await apiFetch(path, { credentials: 'include', ...init });
  const json: unknown = await response.json().catch(() => null);

  if (!response.ok) {
    throw problemError(response, json, 'Could not load your profile.');
  }

  const parsed = zUserProfile.safeParse(json);
  if (!parsed.success) throw new Error('The server returned an unexpected response.');
  return parsed.data;
}

export function fetchProfile(): Promise<UserProfile> {
  return request('/v1/auth/me', {});
}

export function updateProfile(patch: UpdateProfileRequest): Promise<UserProfile> {
  return request('/v1/auth/me', {
    body: JSON.stringify(patch),
    headers: { 'Content-Type': 'application/json' },
    method: 'PATCH',
  });
}
