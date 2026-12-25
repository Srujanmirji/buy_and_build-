import type { ListingDocument } from '@buybuild/contracts/types';
import { postingFailureMessage } from './postingErrors.ts';

/**
 * Proof of ownership, as the website's ListingDocuments offers it. The verified
 * badge is made of these. Only the poster and a reviewer can open them: the app
 * lists what is on file and never shows or links a file.
 */
export const DOCUMENT_KINDS: readonly { kind: ListingDocument['kind']; label: string; hint: string }[] = [
  { kind: 'ownership_proof', label: 'Proof of ownership', hint: 'Sale deed, khata certificate or property tax receipt.' },
  { kind: 'agent_authorization', label: 'Authorisation letter', hint: 'Only if you are listing on an owner’s behalf.' },
];

/** The API's limits for a listing document (PUT /v1/listings/{id}/documents/{kind}). */
export const MAX_DOCUMENT_BYTES = 8 * 1024 * 1024;
export const DOCUMENT_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
/** The API's cap on the file name it keeps. */
export const MAX_DOCUMENT_NAME = 160;

export interface PickedDocument {
  uri: string;
  mimeType: string;
  /** What the phone reports, or null when it does not say; the upload checks the real size again. */
  size: number | null;
  name: string;
}

/** Why a picked file cannot go up, or null when it can. */
export function documentProblem(file: Pick<PickedDocument, 'mimeType' | 'size'>): string | null {
  if (!DOCUMENT_TYPES.includes(file.mimeType)) return 'Send a JPEG, PNG or WebP photo or scan, or a PDF.';
  if (file.size !== null && file.size > MAX_DOCUMENT_BYTES) return 'That file is over 8MB. Send a smaller scan or photo.';
  return null;
}

/** What the camera calls its photos. */
const RANDOM_NAME = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}(\.\w+)?$/i;

/** The name the poster sees it under: the picker's, or a plain one made from the kind. */
export function documentName(file: Pick<PickedDocument, 'name' | 'mimeType'>, kindLabel: string): string {
  const name = file.name.trim();
  if (name && !RANDOM_NAME.test(name)) return name.slice(0, MAX_DOCUMENT_NAME);
  const extension = file.mimeType === 'application/pdf' ? 'pdf' : (file.mimeType.split('/')[1] ?? 'jpg');
  return `${kindLabel}.${extension}`.slice(0, MAX_DOCUMENT_NAME);
}

/** One document per kind: the saved one replaces what was there, and the newest is first. */
export function withDocument(current: ListingDocument[], saved: ListingDocument): ListingDocument[] {
  return [saved, ...current.filter((row) => row.kind !== saved.kind)];
}

export type DocumentUpload = { ok: true; documents: ListingDocument[] } | { ok: false; message: string };

/** Sends one document, and says in words why it did not go, with the list as it stood. */
export async function sendDocument(
  current: ListingDocument[],
  file: PickedDocument,
  send: (file: PickedDocument) => Promise<ListingDocument>,
): Promise<DocumentUpload> {
  const problem = documentProblem(file);
  if (problem) return { ok: false, message: problem };
  try {
    return { ok: true, documents: withDocument(current, await send(file)) };
  } catch (cause) {
    return { ok: false, message: postingFailureMessage(cause, 'Could not upload that file. Try again.') };
  }
}
