import { zAdminAd } from '@buybuild/contracts/schemas';
import type { AdInput, AdminAd, AdPatch } from '@buybuild/contracts/types';
import { problemFrom } from '../../shared/api/problem';
import { apiFetch } from '../../shared/api/api-origin';

const UNEXPECTED = 'The server returned an unexpected response.';

async function adFrom(response: Response, fallback: string): Promise<AdminAd> {
  if (!response.ok) throw await problemFrom(response, fallback);
  const parsed = zAdminAd.safeParse(await response.json());
  if (!parsed.success) throw new Error(UNEXPECTED);
  return parsed.data;
}

function sendJson(method: 'POST' | 'PATCH', path: string, body: unknown): Promise<Response> {
  return apiFetch(path, {
    method,
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}

export async function fetchAdminAds(): Promise<AdminAd[]> {
  const response = await apiFetch('/v1/ads/admin', { credentials: 'include' });
  if (!response.ok) throw await problemFrom(response, 'Could not load ads.');
  const parsed = zAdminAd.array().safeParse(await response.json());
  if (!parsed.success) throw new Error(UNEXPECTED);
  return parsed.data;
}

export async function createAd(input: AdInput): Promise<AdminAd> {
  return adFrom(await sendJson('POST', '/v1/ads/admin', input), 'Could not create the ad.');
}

/** Edits, and pause or resume with `{ isActive }`. */
export async function updateAd(id: string, patch: AdPatch): Promise<AdminAd> {
  return adFrom(
    await sendJson('PATCH', `/v1/ads/admin/${encodeURIComponent(id)}`, patch),
    'Could not save the ad.',
  );
}

export async function setAdImage(id: string, file: File, signal?: AbortSignal): Promise<AdminAd> {
  const response = await apiFetch(`/v1/ads/admin/${encodeURIComponent(id)}/image`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': file.type },
    body: file,
    signal,
  });
  return adFrom(response, 'Could not upload the image.');
}

export async function deleteAd(id: string): Promise<void> {
  const response = await apiFetch(`/v1/ads/admin/${encodeURIComponent(id)}`, {
    method: 'DELETE',
    credentials: 'include',
  });
  if (!response.ok) throw await problemFrom(response, 'Could not delete the ad.');
}
