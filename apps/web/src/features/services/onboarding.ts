import type {
  ListProviderRequest,
  ProfessionalGender,
  SaveProfessionalProfile,
} from '@buybuild/contracts/types';
import { zListProviderRequest, zSaveProfessionalProfile } from '@buybuild/contracts/schemas';
import { CONTACT_DETAILS_MESSAGE, hasContactDetails } from '@buybuild/contracts/contact-details';
import { tradeName, tradeTerms } from '@buybuild/contracts/trade-labels';
import {
  expertRoleChoices,
  genderChoices,
  expertRoleFields,
  rolesFromProfile,
} from './onboarding-options';

/**
 * State for a professional registration, including location overrides.
 */
export interface ProfessionalDraft {
  role: 'provider' | 'expert';
  businessName: string;
  gender: ProfessionalGender | '';
  category: string;
  /** Other sub-services in the same niche it also does; found under those too. */
  alsoCategories: string[];
  locality: string;
  city: string;
  pincode: string;
  /** Kept from a saved listing; the form no longer asks for it. */
  about: string;
  experienceYears: string;
  projectsCompleted: string;
  /** Sheet1 expert roles, as expertRoleChoices values. */
  expertRoles: string[];
  specializations: string;
  languages: string;
  credentials: string;
  modes: ('video' | 'chat' | 'site_visit')[];
}
export const onboardingSteps = ['Your business', 'Service area', 'Professional details', 'Review'];
export const newProfessionalDraft = (
  expert: boolean,
  city = '',
  pincode = '',
): ProfessionalDraft => ({
  role: expert ? 'expert' : 'provider',
  businessName: '',
  gender: '',
  category: expert ? 'expert_advisory' : '',
  alsoCategories: [],
  locality: '',
  city,
  pincode,
  about: '',
  experienceYears: '',
  projectsCompleted: '',
  expertRoles: [],
  specializations: '',
  languages: 'English',
  credentials: '',
  modes: ['video', 'chat'],
});
export const splitValues = (value: string) => [
  ...new Set(
    value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean),
  ),
];
/** Adds or removes one pick from a comma-separated field. */
export const toggleValue = (value: string, item: string) => {
  const items = splitValues(value);
  return (items.includes(item) ? items.filter((each) => each !== item) : [...items, item]).join(
    ', ',
  );
};
export const roleLabels = (roles: readonly string[]) =>
  expertRoleChoices.filter((choice) => roles.includes(choice.value)).map((choice) => choice.label);

/** The profile's headline, written from what was picked rather than typed. */
export function headlineFor(draft: ProfessionalDraft) {
  const where = draft.locality.trim() || draft.city.trim();
  const what =
    draft.role === 'expert' ? roleLabels(draft.expertRoles).join(' · ') : tradeName(draft.category);
  const headline = where && draft.role !== 'expert' ? `${what} in ${where}` : what;
  return (headline.trim().length >= 3 ? headline : 'Professional services').slice(0, 160);
}
export function businessInput(draft: ProfessionalDraft): ListProviderRequest {
  return {
    businessName: draft.businessName.trim(),
    category: draft.category,
    ...(draft.role === 'provider' && draft.alsoCategories.length
      ? {
          alsoCategories: draft.alsoCategories
            .filter((term) => term !== draft.category)
            .slice(0, 10),
        }
      : {}),
    ...(draft.locality.trim() ? { locality: draft.locality.trim() } : {}),
    city: draft.city.trim(),
    about: draft.about.trim(),
    ...(draft.pincode.trim() ? { pincode: draft.pincode.trim() } : {}),
    ...(draft.experienceYears ? { experienceYears: Number(draft.experienceYears) } : {}),
    ...(draft.projectsCompleted ? { projectsCompleted: Number(draft.projectsCompleted) } : {}),
  };
}
export function professionalInput(draft: ProfessionalDraft): SaveProfessionalProfile {
  const expert = draft.role === 'expert';
  const { expertTypes, roleSpecializations } = expertRoleFields(expert ? draft.expertRoles : []);
  return {
    isExpert: expert,
    headline: headlineFor(draft),
    expertTypes,
    specializations: [
      ...new Set([...roleSpecializations, ...splitValues(draft.specializations)]),
    ].slice(0, 30),
    languages: splitValues(draft.languages),
    consultationModes: expert ? draft.modes : [],
    credentials: draft.credentials.trim(),
    ...(draft.gender ? { gender: draft.gender } : {}),
    isActive: true,
  };
}
/** What to do about each answer the schemas refuse; their own messages are for programmers. */
const FIELD_MESSAGES: Partial<
  Record<keyof ListProviderRequest | keyof SaveProfessionalProfile, string>
> = {
  businessName: 'Enter your name or business name (at least 2 letters).',
  category: 'Choose the service you offer.',
  city: 'Enter your city (at least 2 letters).',
  locality: 'Choose your area from the list, or leave it empty.',
  pincode: 'Enter a valid six-digit pincode.',
  experienceYears: 'Choose your experience.',
  projectsCompleted: 'Choose how many projects you have completed.',
  specializations: 'Choose the work you take on from the list.',
  languages: 'Choose up to 10 languages from the list.',
  credentials: 'Choose fewer qualifications.',
};
const fieldMessage = (key: string) =>
  FIELD_MESSAGES[key as keyof typeof FIELD_MESSAGES] ?? 'Check this detail and change it.';
export function onboardingErrors(draft: ProfessionalDraft, step: number): Record<string, string> {
  const errors: Record<string, string> = {};
  const business = zListProviderRequest.safeParse(businessInput(draft));
  const relevant =
    step === 0
      ? ['businessName', 'category']
      : step === 1
        ? ['locality', 'city', 'pincode']
        : step === 2
          ? ['experienceYears', 'projectsCompleted']
          : null;
  if (!business.success)
    for (const issue of business.error.issues) {
      const key = String(issue.path[0]);
      if (!relevant || relevant.includes(key)) errors[key] = fieldMessage(key);
    }
  if (step === 1 || step >= 3)
    for (const key of ['city', 'locality'] as const)
      if (!errors[key] && hasContactDetails(draft[key])) errors[key] = CONTACT_DETAILS_MESSAGE;
  if ((step === 0 || step >= 3) && !errors.businessName && hasContactDetails(draft.businessName))
    errors.businessName = CONTACT_DETAILS_MESSAGE;
  if ((step === 0 || step >= 3) && draft.role === 'expert' && !draft.expertRoles.length)
    errors.expertRoles = 'Choose at least one role.';
  if (step >= 2) {
    const profile = zSaveProfessionalProfile.safeParse(professionalInput(draft));
    if (!profile.success)
      for (const issue of profile.error.issues) {
        const key = String(issue.path[0]);
        errors[key] = fieldMessage(key);
      }
    if (draft.role === 'expert' && !draft.modes.length)
      errors.modes = 'Choose at least one consultation mode.';
  }
  return errors;
}
/** Bounded form values only; the server remains the authority for validation. */
export function restoreProfessionalDraft(
  raw: string | null,
  fallback: ProfessionalDraft,
): ProfessionalDraft {
  try {
    const input: unknown = JSON.parse(raw ?? 'null');
    if (!input || typeof input !== 'object') return fallback;
    const source = input as Record<string, unknown>;
    const result = { ...fallback };
    for (const key of [
      'businessName',
      'category',
      'locality',
      'city',
      'pincode',
      'about',
      'experienceYears',
      'projectsCompleted',
      'specializations',
      'languages',
      'credentials',
    ] as const)
      if (typeof source[key] === 'string') result[key] = source[key].slice(0, 4000);
    result.gender = genderChoices.find(({ value }) => value === source.gender)?.value ?? '';
    if (source.role === 'expert' || source.role === 'provider') result.role = source.role;
    const strings = (value: unknown) =>
      Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
    result.alsoCategories = strings(source.alsoCategories)
      .filter((term) => tradeTerms.includes(term))
      .slice(0, 10);
    // Drafts saved before roles came from Sheet1 kept them as expertTypes.
    result.expertRoles = rolesFromProfile(
      [...strings(source.expertRoles), ...strings(source.expertTypes)],
      [],
    );
    if (Array.isArray(source.modes))
      result.modes = source.modes.filter(
        (value): value is ProfessionalDraft['modes'][number] =>
          value === 'video' || value === 'chat' || value === 'site_visit',
      );
    if (result.role === 'expert') result.alsoCategories = [];
    if (result.role === 'expert') result.category = 'expert_advisory';
    else if (result.category === 'expert_advisory') result.category = '';
    return result;
  } catch {
    return fallback;
  }
}
