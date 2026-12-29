import type { ProviderCheckDecision, ProviderCheckKind } from '@buybuild/contracts/types';
import {
  zProviderCheckReference,
  zProviderVerificationCheck,
  zProviderVerificationChecks,
} from '@buybuild/contracts/schemas';
import { problemError } from './problem';
import { apiFetch } from './api-origin';

/**
 * The evidence behind the Verified badge. The owner sends it from their
 * business dashboard and our team decides on it from the services admin, so
 * the calls live here rather than in either feature.
 */

/** What each check is called, and what its number is called, in both places. */
export const CHECK_TEXT: Record<ProviderCheckKind, { name: string; reference: string }> = {
  identity: { name: 'PAN card', reference: 'PAN number' },
  gstin: { name: 'GSTIN', reference: 'GSTIN' },
  trade_licence: { name: 'Trade licence', reference: 'Licence number' },
  coa: { name: 'Council of Architecture registration', reference: 'CoA registration number' },
};

/** The types the server takes, and its limit. Checked here too, so a big file fails fast. */
export const CHECK_FILE_TYPES = 'image/jpeg,image/png,image/webp,application/pdf';
export const CHECK_MAX_BYTES = 8 * 1024 * 1024;

const ownerPath = (providerId: string) =>
  `/v1/services/providers/${encodeURIComponent(providerId)}/checks`;
const adminPath = (providerId: string) =>
  `/v1/services/admin/providers/${encodeURIComponent(providerId)}/checks`;

async function call<T>(
  url: string,
  schema: { parse: (value: unknown) => T },
  fallback: string,
  init: RequestInit = {},
): Promise<T> {
  const response = await apiFetch(url, { credentials: 'include', ...init });
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) throw problemError(response, json, fallback);
  return schema.parse(json);
}

/**
 * The full PAN on a business's identity check, for our team. Shown everywhere
 * else by its last four; the server logs every reveal, so this is fetched only
 * when an admin asks for it.
 */
export const revealIdentityReference = (providerId: string) =>
  call(
    `${adminPath(providerId)}/identity/reference`,
    zProviderCheckReference,
    'Could not show the PAN.',
  ).then((body) => body.reference);

export const myChecks = (providerId: string) =>
  call(ownerPath(providerId), zProviderVerificationChecks, 'Could not load your checks.');

/**
 * One file per check, as the raw body. The number goes in a header, never the
 * address; the name goes URI-encoded, since headers carry Latin-1 only.
 */
export const sendCheck = (
  providerId: string,
  kind: ProviderCheckKind,
  file: File,
  reference: string,
) =>
  call(
    `${ownerPath(providerId)}/${kind}`,
    zProviderVerificationCheck,
    'Could not send that file.',
    {
      method: 'PUT',
      headers: {
        'Content-Type': file.type,
        'X-Reference': reference,
        'X-File-Name': encodeURIComponent(file.name),
      },
      body: file,
    },
  );

export const checksForReview = (providerId: string) =>
  call(adminPath(providerId), zProviderVerificationChecks, 'Could not load the evidence.');

/** The decision names the upload it was made on; a file sent since is refused with 409. */
export const decideCheck = (
  providerId: string,
  kind: ProviderCheckKind,
  decision: ProviderCheckDecision,
) =>
  call(`${adminPath(providerId)}/${kind}`, zProviderVerificationCheck, 'Could not save that.', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(decision),
  });

/** A plain link: the browser sends the cookie, and the file never passes through script. */
export const checkFileHref = (
  providerId: string,
  kind: ProviderCheckKind,
  viewer: 'owner' | 'admin',
) => `${viewer === 'admin' ? adminPath(providerId) : ownerPath(providerId)}/${kind}/file`;
