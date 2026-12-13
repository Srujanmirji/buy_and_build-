import type { Category, OwnerListingDraft } from './post-property.ts';
import { unitForCategory } from './post-terms.ts';

/**
 * The changes a basics answer brings with it, shared by the website's
 * BasicsStep and the app's posting wizard so the two cannot drift.
 */

/** Answers from later steps that a change of purpose or category would turn into different questions. */
export function hasLaterAnswers(draft: OwnerListingDraft): boolean {
  return [draft.price, draft.area, draft.bedrooms, draft.title].some((value) => value.trim() !== '') ||
    draft.pgRooms.length > 0 ||
    draft.amenities.length > 0 ||
    draft.otherRooms.length > 0 ||
    draft.overlooking.length > 0;
}

/** Only an agent says how they are listing it. */
export function rolePatch(role: OwnerListingDraft['role']): Partial<OwnerListingDraft> {
  return role === 'agent' ? { role } : { role, agentMandate: '' };
}

/** A PG is only ever rented, so selling one starts the kind again. */
export function purposePatch(draft: Pick<OwnerListingDraft, 'category'>, purpose: OwnerListingDraft['purpose']): Partial<OwnerListingDraft> {
  if (purpose === 'sale' && draft.category === 'pg') return { purpose, category: 'residential', propertyType: '', occupancy: '' };
  return purpose === 'sale' ? { purpose, occupancy: '' } : { purpose, transactionType: '' };
}

/** A shop is not a kind of flat: changing the group clears the kind. */
export function categoryPatch(
  draft: Pick<OwnerListingDraft, 'occupancy' | 'areaUnit' | 'area'>,
  category: Category,
): Partial<OwnerListingDraft> {
  if (category === 'pg') return { category, propertyType: 'pg', purpose: 'rent', transactionType: '', occupancy: '' };
  return {
    category,
    propertyType: '',
    occupancy: category === 'residential' ? draft.occupancy : '',
    ...unitForCategory(draft, category),
  };
}

/** A new kind takes new follow-up answers: an office is never "in a mall". */
export function typePatch(propertyType: OwnerListingDraft['propertyType']): Partial<OwnerListingDraft> {
  return { propertyType, propertySubtype: '', locatedIn: '' };
}
