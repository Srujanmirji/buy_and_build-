import type { PublicProvider, SavePortfolioItem } from '@buybuild/contracts/types';
import { tradeLabel } from './providerDisplay.ts';

/** "Add a finished job": its limits are the server's (`SavePortfolioItem`). */

export const MAX_JOBS = 50;
const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export interface WorkDraft {
  title: string;
  category: string;
  city: string;
  year: string;
  description: string;
}

/** The business's own trade and the other services it does, as its page names them. */
export function workKinds({
  category,
  alsoCategories = [],
}: Pick<PublicProvider, 'category' | 'alsoCategories'>): string[] {
  return [...new Set([category, ...alsoCategories].map(tradeLabel))];
}

/** Whether anything typed, picked or attached would be lost by leaving. */
export function hasWorkChanges(draft: WorkDraft, first: WorkDraft, hasPhoto: boolean): boolean {
  return (
    hasPhoto || (Object.keys(first) as (keyof WorkDraft)[]).some((key) => draft[key] !== first[key])
  );
}

export type WorkField = keyof WorkDraft | 'photo';

export type BuiltWork =
  { ok: true; request: SavePortfolioItem } | { ok: false; error: string; field: WorkField };

/** The server takes a job without a photo, but the app has no way to add one later. */
export function buildWork(draft: WorkDraft, hasPhoto: boolean): BuiltWork {
  const fail = (field: WorkField, error: string): BuiltWork => ({ ok: false, error, field });
  const title = draft.title.trim();
  const city = draft.city.trim();
  const description = draft.description.trim();
  const year = Number(draft.year);

  if (title.length < 3) return fail('title', 'Enter the name of the job, at least 3 letters.');
  if (draft.category === '') return fail('category', 'Choose the kind of work.');
  if (city.length < 2) return fail('city', 'Enter the city.');
  if (!Number.isInteger(year) || year < 1900 || year > 2100)
    return fail('year', 'Enter the year as four digits, like 2026.');
  if (description.length < 10)
    return fail('description', 'Say more about the job, at least 10 characters.');

  if (!hasPhoto) return fail('photo', 'Choose a photo of the job.');

  return {
    ok: true,
    // The server takes a link or a file; the app only sends files.
    request: { title, category: draft.category, city, year, description, imageUrl: '' },
  };
}

/** Why a picked photo cannot go up, or null when it can. A null size is checked as it uploads. */
export function photoProblem(file: { mimeType: string; size: number | null }): string | null {
  if (!PHOTO_TYPES.includes(file.mimeType)) return 'Choose a JPEG, PNG or WebP photo.';
  if (file.size !== null && file.size > MAX_PHOTO_BYTES)
    return 'That photo is over 8 MB. Choose a smaller one.';
  return null;
}

export type WorkSent = { ok: true } | { ok: false; createdId: string | null; message: string };

/**
 * Adds the job, then its photo. `createdId` comes back when only the photo
 * failed: sending it in again retries the photo and never adds the job twice.
 */
export async function sendWork<Photo>({
  createdId,
  request,
  photo,
  add,
  upload,
}: {
  createdId: string | null;
  request: SavePortfolioItem;
  photo: Photo | null;
  add: (request: SavePortfolioItem) => Promise<{ id: string }>;
  upload: (id: string, photo: Photo) => Promise<unknown>;
}): Promise<WorkSent> {
  let id = createdId;
  try {
    id ??= (await add(request)).id;
    if (photo !== null) await upload(id, photo);
    return { ok: true };
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : 'Could not add the job.';
    return { ok: false, createdId: id, message };
  }
}
