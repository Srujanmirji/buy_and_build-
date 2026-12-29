import {
  zProfessionalSettings,
  zProviderInterestSummary,
  zProviderVerificationCheck,
  zProviderVerificationChecks,
  zServiceMutationResult,
} from '@buybuild/contracts/schemas';
import type {
  PortfolioItem,
  ProviderCheckKind,
  ProviderInterestSummary,
  ProviderVerificationCheck,
  ProviderVerificationChecks,
  SavePortfolioItem,
} from '@buybuild/contracts/types';
import { apiRequest, apiUpload, parsedWith } from '@/lib/api';
import type { UploadOptions } from '@/lib/upload';
import { checkHeaders } from './checkRules';
import { photoProblem } from './jobForm';

/** What only the owner of a business may read or change. */

/** Counts, the work asked for and the area. Never who. */
export function getInterestSummary(listingCode: string): Promise<ProviderInterestSummary> {
  return apiRequest(
    `/v1/providers/mine/${encodeURIComponent(listingCode)}/interests`,
    parsedWith(zProviderInterestSummary),
    { fallbackError: 'Could not load interest.' },
  );
}

/** Only the finished jobs are read; the parse drops the owner's profile and gender. */
const zMyWork = zProfessionalSettings.pick({ portfolio: true });

export async function listMyWork(providerId: string): Promise<PortfolioItem[]> {
  const { portfolio } = await apiRequest(
    `/v1/services/professionals/${encodeURIComponent(providerId)}/settings`,
    parsedWith(zMyWork),
    { fallbackError: 'Could not load your work.' },
  );
  return portfolio;
}

export function addWork(providerId: string, body: SavePortfolioItem): Promise<{ id: string }> {
  return apiRequest(
    `/v1/services/professionals/${encodeURIComponent(providerId)}/portfolio`,
    parsedWith(zServiceMutationResult),
    { method: 'POST', body, fallbackError: 'Could not add the job.' },
  );
}

export async function uploadWorkPhoto(
  id: string,
  photo: { uri: string; mimeType: string },
  upload: UploadOptions = {},
): Promise<void> {
  // A local file: or content: URI read into a Blob, which fetch sends as the body.
  const blob = await (await fetch(photo.uri)).blob();
  const problem = photoProblem({ mimeType: photo.mimeType, size: blob.size });
  if (problem) throw new Error(problem);
  await apiUpload(
    `/v1/services/portfolio/${encodeURIComponent(id)}/image`,
    blob,
    photo.mimeType,
    'Could not upload the photo.',
    parsedWith(zServiceMutationResult),
    'PUT',
    {},
    upload,
  );
}

export function removeWork(id: string): Promise<{ id: string }> {
  return apiRequest(
    `/v1/services/portfolio/${encodeURIComponent(id)}`,
    parsedWith(zServiceMutationResult),
    { method: 'DELETE', fallbackError: 'Could not remove the job.' },
  );
}

const checksPath = (providerId: string) =>
  `/v1/services/providers/${encodeURIComponent(providerId)}/checks`;

/** What has been sent for the Verified badge. A PAN comes back as its last four only. */
export function getChecks(providerId: string): Promise<ProviderVerificationChecks> {
  return apiRequest(checksPath(providerId), parsedWith(zProviderVerificationChecks), {
    fallbackError: 'Could not load your checks.',
  });
}

/** One file per check, as the raw body; the number goes in a header, never the address. */
export async function sendCheck(
  providerId: string,
  kind: ProviderCheckKind,
  file: { uri: string; mimeType: string; name: string },
  reference: string,
  upload: UploadOptions = {},
): Promise<ProviderVerificationCheck> {
  const blob = await (await fetch(file.uri)).blob();
  const problem = photoProblem({ mimeType: file.mimeType, size: blob.size });
  if (problem) throw new Error(problem);
  return apiUpload(
    `${checksPath(providerId)}/${encodeURIComponent(kind)}`,
    blob,
    file.mimeType,
    'Could not send that file.',
    parsedWith(zProviderVerificationCheck),
    'PUT',
    checkHeaders(reference, file.name),
    upload,
  );
}
