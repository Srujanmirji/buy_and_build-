import type {
  ExpertType,
  ListProviderRequest,
  SaveProfessionalProfile,
} from '@buybuild/contracts/types';
import {
  zExpertType,
  zListProviderRequest,
  zSaveProfessionalProfile,
} from '@buybuild/contracts/schemas';

export interface ProfessionalDraft {
  role: 'provider' | 'expert';
  businessName: string;
  category: string;
  locality: string;
  city: string;
  pincode: string;
  about: string;
  experienceYears: string;
  projectsCompleted: string;
  headline: string;
  expertTypes: ExpertType[];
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
  category: expert ? 'expert_advisory' : '',
  locality: '',
  city,
  pincode,
  about: '',
  experienceYears: '',
  projectsCompleted: '',
  headline: '',
  expertTypes: [],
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
export function businessInput(draft: ProfessionalDraft): ListProviderRequest {
  return {
    businessName: draft.businessName.trim(),
    category: draft.category,
    locality: draft.locality.trim(),
    city: draft.city.trim(),
    about: draft.about.trim(),
    ...(draft.pincode.trim() ? { pincode: draft.pincode.trim() } : {}),
    ...(draft.experienceYears ? { experienceYears: Number(draft.experienceYears) } : {}),
    ...(draft.projectsCompleted ? { projectsCompleted: Number(draft.projectsCompleted) } : {}),
  };
}
export function professionalInput(draft: ProfessionalDraft): SaveProfessionalProfile {
  const expert = draft.role === 'expert';
  return {
    isExpert: expert,
    headline: draft.headline.trim(),
    expertTypes: expert ? draft.expertTypes : [],
    specializations: splitValues(draft.specializations),
    languages: splitValues(draft.languages),
    consultationModes: expert ? draft.modes : [],
    credentials: draft.credentials.trim(),
    isActive: true,
  };
}
export function onboardingErrors(draft: ProfessionalDraft, step: number): Record<string, string> {
  const errors: Record<string, string> = {};
  const business = zListProviderRequest.safeParse(businessInput(draft));
  const relevant =
    step === 0
      ? ['businessName', 'category']
      : step === 1
        ? ['locality', 'city', 'pincode']
        : step === 2
          ? ['about', 'experienceYears', 'projectsCompleted']
          : null;
  if (!business.success)
    for (const issue of business.error.issues) {
      const key = String(issue.path[0]);
      if (!relevant || relevant.includes(key)) errors[key] = issue.message;
    }
  if (step >= 2) {
    const profile = zSaveProfessionalProfile.safeParse(professionalInput(draft));
    if (!profile.success)
      for (const issue of profile.error.issues) errors[String(issue.path[0])] = issue.message;
    if (draft.role === 'expert' && !draft.expertTypes.length)
      errors.expertTypes = 'Choose at least one professional role.';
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
      'headline',
      'specializations',
      'languages',
      'credentials',
    ] as const)
      if (typeof source[key] === 'string') result[key] = source[key].slice(0, 4000);
    if (source.role === 'expert' || source.role === 'provider') result.role = source.role;
    if (Array.isArray(source.expertTypes))
      result.expertTypes = source.expertTypes
        .filter((value): value is ExpertType => zExpertType.safeParse(value).success)
        .slice(0, 21);
    if (Array.isArray(source.modes))
      result.modes = source.modes.filter(
        (value): value is ProfessionalDraft['modes'][number] =>
          value === 'video' || value === 'chat' || value === 'site_visit',
      );
    if (result.role === 'expert') result.category = 'expert_advisory';
    else if (result.category === 'expert_advisory') result.category = '';
    return result;
  } catch {
    return fallback;
  }
}
