import {
  zServiceCatalogue,
  zServiceWorkspace,
  zServiceOffering,
  zServiceMutationResult,
  zPublicProvider,
} from '@buybuild/contracts/schemas';
import { problemError } from '../../shared/api/problem';
export async function serviceCall<T>(
  path: string,
  schema: { safeParse: (v: unknown) => { success: boolean; data?: T } },
  options: RequestInit = {},
): Promise<T> {
  const response = await fetch(`/v1/services${path}`, { credentials: 'include', ...options });
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) throw problemError(response, json, 'Could not load services.');
  const parsed = schema.safeParse(json);
  if (!parsed.success || parsed.data === undefined)
    throw new Error('The server returned an unexpected response.');
  return parsed.data;
}
export const catalogue = () => serviceCall('/catalogue', zServiceCatalogue);
export const workspace = (admin = false) =>
  serviceCall(admin ? '/admin/workspace' : '/workspace', zServiceWorkspace);
export const serviceOfferings = (serviceId?: string, providerCode?: string) =>
  serviceCall(
    `/offerings?${new URLSearchParams({ ...(serviceId ? { serviceId } : {}), ...(providerCode ? { providerCode } : {}) })}`,
    zServiceOffering.array(),
  );
export const mutateService = (path: string, body: unknown, method = 'POST') =>
  serviceCall(path, zServiceMutationResult, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
export async function uploadPortfolioImage(id: string, file: File): Promise<void> {
  const response = await fetch(`/v1/services/portfolio/${encodeURIComponent(id)}/image`, {
    method: 'PUT',
    credentials: 'include',
    headers: { 'Content-Type': file.type },
    body: file,
  });
  if (!response.ok) {
    const json: unknown = await response.json().catch(() => null);
    throw problemError(response, json, 'Could not upload the project image.');
  }
}
export async function myBusinesses() {
  const response = await fetch('/v1/providers/mine', { credentials: 'include' });
  const json: unknown = await response.json();
  if (!response.ok) throw problemError(response, json, 'Could not load your businesses.');
  return zPublicProvider.array().parse(json);
}
export const fieldClass =
  'w-full rounded-xl border border-outline-variant bg-white px-4 py-3 text-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary';
