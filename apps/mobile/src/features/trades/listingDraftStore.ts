/** The new business listing as typed. `listingDraft.ts` hands this the secure store. */
import { createDraftStore } from '../../lib/draftStore.ts';
import type { SecureBackend } from '../../lib/tokenStore.ts';
import type { BusinessDraft } from './businessForm.ts';

const TEXT = [
  'businessName',
  'category',
  'about',
  'locality',
  'city',
  'pincode',
  'experienceYears',
  'projectsCompleted',
] as const;

function isWhole(draft: Record<string, unknown>): boolean {
  const also: unknown = draft.alsoCategories ?? [];
  return (
    TEXT.every((key) => typeof draft[key] === 'string') &&
    Array.isArray(also) &&
    also.every((slug) => typeof slug === 'string')
  );
}

export const createListingDraftStore = (backend: SecureBackend, key: string) =>
  createDraftStore<BusinessDraft>(backend, key, isWhole);
