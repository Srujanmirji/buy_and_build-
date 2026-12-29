import { canonicalServiceType } from '@buybuild/contracts/service-taxonomy';
import type { ListProviderRequest, OwnProvider, UpdateProviderRequest } from '@buybuild/contracts/types';
import { otherKinds } from './catalogue.ts';

/** The server takes no more other services than this. */
export const MAX_OTHER = 10;

/** Each once by the name the server files it under, never the main trade, ten at the most. */
function others(main: string, list: readonly string[] = []): string[] {
  const own = canonicalServiceType(main);
  return [...new Set(list.map(canonicalServiceType))].filter((slug) => slug !== own).slice(0, MAX_OTHER);
}

/** One tick or untick. The eleventh is not added. */
export function toggleOther(list: readonly string[], slug: string): string[] {
  if (list.includes(slug)) return list.filter((each) => each !== slug);
  return list.length < MAX_OTHER ? [...list, slug] : [...list];
}

/** After the main trade changes: only what the new one's groups offer. */
export function keptFor(main: string, list: readonly string[] = []): string[] {
  const offered = new Set(otherKinds(main).flatMap((group) => group.kinds.map((kind) => kind.slug)));
  return list.filter((slug) => offered.has(slug));
}

/** The "List your business" form as typed. Its rules live here so they are tested without a phone. */
export interface BusinessDraft {
  businessName: string;
  category: ListProviderRequest['category'] | '';
  about: string;
  locality: string;
  city: string;
  pincode: string;
  experienceYears: string;
  projectsCompleted: string;
  /** The other services ticked. Left out until one is. */
  alsoCategories?: readonly string[];
}

/** What to fix, and the field it sits under. */
export interface BusinessProblem {
  message: string;
  field?: keyof BusinessDraft;
}

export type BuiltBusiness =
  | { ok: true; request: ListProviderRequest }
  | { ok: false; error: string; field?: keyof BusinessDraft };

/** Refuses a number a person cannot have worked, rather than sending it on. */
function parseCount(text: string, ceiling: number): number | null {
  const value = Number(text);
  return Number.isInteger(value) && value >= 0 && value <= ceiling ? value : null;
}

/** The request to send, or the one sentence that says what to fix first. */
export function buildBusiness(draft: BusinessDraft): BuiltBusiness {
  const fail = (field: keyof BusinessDraft, error: string): BuiltBusiness => ({ ok: false, error, field });
  const businessName = draft.businessName.trim();
  const locality = draft.locality.trim();
  const city = draft.city.trim();
  const about = draft.about.trim();

  if (businessName.length < 3) return fail('businessName', 'Enter the name of the business.');
  if (draft.category === '') return fail('category', 'Choose the trade you work in.');
  if (locality === '') return fail('locality', 'Enter the locality you work from.');
  if (city === '') return fail('city', 'Enter the city.');
  // The directory is searched by area, and the pincode is what places a business in one.
  if (!/^[1-9][0-9]{5}$/.test(draft.pincode)) return fail('pincode', 'Enter a 6-digit pincode.');

  // A working lifetime, generously. Anything past it is a typo, and a
  // directory sorted on "97 years' experience" is a directory nobody trusts.
  const hasYears = draft.experienceYears.trim() !== '';
  const years = hasYears ? parseCount(draft.experienceYears, 70) : null;
  if (hasYears && years === null) return fail('experienceYears', 'Years of experience should be a whole number up to 70.');

  const hasProjects = draft.projectsCompleted.trim() !== '';
  const projects = hasProjects ? parseCount(draft.projectsCompleted, 100_000) : null;
  if (hasProjects && projects === null) return fail('projectsCompleted', 'Projects completed should be a whole number.');
  const alsoCategories = others(draft.category, draft.alsoCategories);

  return {
    ok: true,
    request: {
      businessName,
      category: draft.category,
      ...(alsoCategories.length === 0 ? {} : { alsoCategories }),
      ...(about === '' ? {} : { about }),
      locality,
      city,
      pincode: draft.pincode,
      ...(years === null ? {} : { experienceYears: years }),
      ...(projects === null ? {} : { projectsCompleted: projects }),
    },
  };
}

/** Whether anything typed or picked differs from how the form opened. */
export function hasBusinessChanges(draft: BusinessDraft, first: BusinessDraft): boolean {
  const said = ({ alsoCategories = [], ...typed }: BusinessDraft) =>
    JSON.stringify([Object.entries(typed).sort(), [...alsoCategories].sort()]);
  return said(draft) !== said(first);
}

/** The listing form filled with a business, for editing it. */
export function businessDraft(business: OwnProvider): BusinessDraft {
  const count = (value: number) => (value > 0 ? String(value) : '');
  const also = others(business.category, business.alsoCategories);
  return {
    businessName: business.businessName,
    category: business.category,
    about: business.about ?? '',
    locality: business.locality,
    city: business.city,
    pincode: business.pincode ?? '',
    experienceYears: count(business.experienceYears),
    projectsCompleted: count(business.projectsCompleted),
    ...(also.length === 0 ? {} : { alsoCategories: also }),
  };
}

export type BuiltBusinessEdit =
  | { ok: true; changes: UpdateProviderRequest }
  | { ok: false; error: string; field?: keyof BusinessDraft };

/**
 * Only what changed, under the listing form's rules. The trade cannot change,
 * and the server refuses an edit with nothing in it.
 */
export function buildBusinessEdit(draft: BusinessDraft, business: OwnProvider): BuiltBusinessEdit {
  const built = buildBusiness(draft);
  if (!built.ok) return built;
  const { businessName, about = '', locality = '', city, pincode, experienceYears = 0, projectsCompleted = 0 } = built.request;
  const also = others(business.category, draft.alsoCategories);
  const listed = others(business.category, business.alsoCategories);
  // The same services in another order are not a change.
  const isSame = also.length === listed.length && also.every((slug) => listed.includes(slug));
  const changes: UpdateProviderRequest = {
    ...(businessName === business.businessName ? {} : { businessName }),
    ...(about === (business.about ?? '') ? {} : { about }),
    ...(locality === business.locality ? {} : { locality }),
    ...(city === business.city ? {} : { city }),
    ...(pincode === (business.pincode ?? undefined) ? {} : { pincode }),
    ...(experienceYears === business.experienceYears ? {} : { experienceYears }),
    ...(projectsCompleted === business.projectsCompleted ? {} : { projectsCompleted }),
    // The list replaces what was there, so an empty one clears it.
    ...(isSame ? {} : { alsoCategories: also }),
  };
  if (Object.keys(changes).length === 0) return { ok: false, error: 'Change a detail first.' };
  return { ok: true, changes };
}
