import type { ExpertType } from '@buybuild/contracts/types';
import { zExpertType } from '@buybuild/contracts/schemas';
import { canonicalServiceType } from '@buybuild/contracts/service-taxonomy';
import { expertFilters, providerFilters } from './directory-catalogue';
import { expertSpecializations } from './service-types';

/**
 * Everything the onboarding form offers as a pick, so a professional types as
 * little as possible — and so has nowhere to type a phone number.
 *
 * The trades and expert roles come from the directory's own filters (the
 * client's Sheet1), so what someone registers as is exactly what customers
 * filter by.
 */

const ACRONYMS = new Set(['AC', 'TV', 'CCTV', 'POP', 'B2B', 'HVAC', '2D', '3D']);

/** "WIRING & ELECRTICIAN" → "Wiring & Elecrtician"; acronyms stay upper case. */
export function titleCase(label: string) {
  return label
    .trim()
    .split(/\s+/)
    .map((word) =>
      ACRONYMS.has(word.toUpperCase())
        ? word.toUpperCase()
        : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(),
    )
    .join(' ');
}

export interface TradeChoice {
  /** The category the listing is saved under: the filter's own term. */
  term: string;
  label: string;
}

export interface TradeNiche {
  id: string;
  heading: string;
  section: string;
  choices: TradeChoice[];
}

const B2B = /^(CCTV )?B2B$/i;

/** Sheet1's provider niches, each with the trades a professional can register under. */
export const tradeNiches: TradeNiche[] = providerFilters.flatMap((section) =>
  section.niches.map((niche) => {
    const seen = new Set<string>();
    const choices: TradeChoice[] = [];
    for (const option of niche.options) {
      if (option.all) continue;
      const term = canonicalServiceType(option.terms[0]!);
      if (seen.has(term)) continue;
      seen.add(term);
      choices.push({
        term,
        label: B2B.test(option.label)
          ? `${titleCase(niche.heading)} for businesses`
          : titleCase(option.label),
      });
    }
    return {
      id: niche.id,
      heading: titleCase(niche.heading),
      section: titleCase(section.heading ?? 'More services'),
      choices,
    };
  }),
);

/** The niche a saved category belongs to — the first one listing it. */
export function nicheForTerm(term: string) {
  return tradeNiches.find((niche) => niche.choices.some((choice) => choice.term === term));
}

export function tradeLabel(term: string) {
  return nicheForTerm(term)?.choices.find((choice) => choice.term === term)?.label;
}

/** Every trade term a professional can register under, once each. */
export const tradeTerms = [
  ...new Set(tradeNiches.flatMap((niche) => niche.choices.map((choice) => choice.term))),
];

export interface ExpertRoleChoice {
  /** What is saved: an expert type where the API knows one, else a specialization. */
  value: string;
  label: string;
  expertType?: ExpertType;
}

/**
 * Sheet1's expert roles. The expert search matches a role against expert
 * types and specializations alike, so a role outside the API's expert-type
 * list (astrologer, tax consultant) is saved as a specialization and is still
 * found by its filter.
 */
export const expertRoleChoices: ExpertRoleChoice[] = expertFilters
  .flatMap((section) => section.niches.flatMap((niche) => niche.options))
  .filter((option) => !option.all)
  .map((option) => {
    const value = option.terms[1] ?? titleCase(option.label);
    const known = zExpertType.safeParse(value);
    return {
      value,
      label: titleCase(option.label),
      ...(known.success ? { expertType: known.data } : {}),
    };
  });

/** Splits picked roles into what the API stores them as. */
export function expertRoleFields(values: readonly string[]) {
  const picked = expertRoleChoices.filter((choice) => values.includes(choice.value));
  return {
    expertTypes: picked.flatMap((choice) => (choice.expertType ? [choice.expertType] : [])),
    roleSpecializations: picked.flatMap((choice) => (choice.expertType ? [] : [choice.value])),
  };
}

/** The roles a saved profile already has, read back from its two fields. */
export function rolesFromProfile(
  expertTypes: readonly string[],
  specializations: readonly string[],
) {
  const saved = new Set([...expertTypes, ...specializations].map((value) => value.toLowerCase()));
  return expertRoleChoices
    .filter((choice) => saved.has(choice.value.toLowerCase()))
    .map((choice) => choice.value);
}

export const experienceChoices = [
  ...Array.from({ length: 31 }, (_, years) => years),
  35,
  40,
  50,
].map((years) => ({
  value: String(years),
  label: years === 0 ? 'Less than a year' : years === 1 ? '1 year' : `${years} years`,
}));

export const projectChoices = [0, 5].map((count) => ({
  value: String(count),
  label: count === 0 ? 'Just starting' : `${count.toLocaleString('en-IN')}+`,
}));

export const languageChoices = [
  'Assamese',
  'Bengali',
  'Bodo',
  'Dogri',
  'English',
  'Gujarati',
  'Hindi',
  'Kannada',
  'Kashmiri',
  'Konkani',
  'Maithili',
  'Malayalam',
  'Manipuri (Meitei)',
  'Marathi',
  'Nepali',
  'Odia',
  'Punjabi',
  'Sanskrit',
  'Santali',
  'Sindhi',
  'Tamil',
  'Telugu',
  'Urdu',
  'Bhili',
  'Garo',
  'Khasi',
  'Mizo',
  'Tulu',
];

export const genderChoices = [
  { value: 'woman', label: 'Female' },
  { value: 'man', label: 'Male' },
  { value: 'non_binary', label: 'Non-binary' },
  { value: 'transgender', label: 'Transgender' },
  { value: 'self_described', label: 'Another gender' },
  { value: 'prefer_not_to_say', label: 'Prefer not to say' },
] as const;

/** What a service provider can say about the kind of work they take. */
export const providerSpecializationChoices = [
  'Residential',
  'Commercial',
  'Industrial',
  'New construction',
  'Renovation',
  'Repairs and maintenance',
  'Emergency call-outs',
  'Government and institutional',
];

export const expertSpecializationChoices = expertSpecializations;

export const providerCredentialChoices = [
  'No formal qualification',
  'ITI certified',
  'Government licensed',
  'Diploma holder',
  'Trade apprenticeship',
];

export const providerWorkCredentialChoices = [
  'Own tools and equipment',
  'Own team of workers',
  'Written warranty on work',
  'GST registered',
];

export const expertCredentialChoices = [
  'No formal qualification',
  'B.E. / B.Tech (Civil)',
  'M.E. / M.Tech',
  'B.Arch',
  'M.Arch',
  'Diploma in civil engineering',
  'Council of Architecture registered',
  'Chartered Engineer (IEI)',
  'Licensed surveyor or valuer',
  'Interior design qualification',
  'Chartered Accountant',
  'Law degree',
  'Vastu certification',
];
