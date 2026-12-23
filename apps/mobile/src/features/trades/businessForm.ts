import type { ListProviderRequest } from '@buybuild/contracts/types';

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
}

export type BuiltBusiness = { ok: true; request: ListProviderRequest } | { ok: false; error: string };

/** Refuses a number a person cannot have worked, rather than sending it on. */
function parseCount(text: string, ceiling: number): number | null {
  const value = Number(text);
  return Number.isInteger(value) && value >= 0 && value <= ceiling ? value : null;
}

/** The request to send, or the one sentence that says what to fix first. */
export function buildBusiness(draft: BusinessDraft): BuiltBusiness {
  const fail = (error: string): BuiltBusiness => ({ ok: false, error });
  const businessName = draft.businessName.trim();
  const locality = draft.locality.trim();
  const city = draft.city.trim();
  const about = draft.about.trim();

  if (businessName.length < 3) return fail('Enter the name of the business.');
  if (draft.category === '') return fail('Choose the trade you work in.');
  if (locality === '') return fail('Enter the locality you work from.');
  if (city === '') return fail('Enter the city.');
  // The directory is searched by area, and the pincode is what places a business in one.
  if (!/^[1-9][0-9]{5}$/.test(draft.pincode)) return fail('Enter a 6-digit pincode.');

  // A working lifetime, generously. Anything past it is a typo, and a
  // directory sorted on "97 years' experience" is a directory nobody trusts.
  const hasYears = draft.experienceYears.trim() !== '';
  const years = hasYears ? parseCount(draft.experienceYears, 70) : null;
  if (hasYears && years === null) return fail('Years of experience should be a whole number up to 70.');

  const hasProjects = draft.projectsCompleted.trim() !== '';
  const projects = hasProjects ? parseCount(draft.projectsCompleted, 100_000) : null;
  if (hasProjects && projects === null) return fail('Projects completed should be a whole number.');

  return {
    ok: true,
    request: {
      businessName,
      category: draft.category,
      ...(about === '' ? {} : { about }),
      locality,
      city,
      pincode: draft.pincode,
      ...(years === null ? {} : { experienceYears: years }),
      ...(projects === null ? {} : { projectsCompleted: projects }),
    },
  };
}
