/**
 * The experts list: its filters as route parameters (project rule: a search
 * lives in the URL), what they ask the server, and the words about an expert.
 */
import type { ProfessionalProfile, PublicProvider } from '@buybuild/contracts/types';
import { EXPERT_ROLES, expertTerms, findRole, type ExpertRole } from './expertRoles.ts';

/** The server refuses longer words. */
export const MAX_EXPERT_SEARCH = 160;
const EVERY_CITY = 'all';

export interface ExpertFilters {
  /** A role's id, or ''. */
  type: string;
  q: string;
  /** '' is every city. */
  city: string;
}

/** Anything unknown is dropped. A link's city wins; else the buyer's district, when known. */
export function expertFilters(
  params: Record<string, string | string[] | undefined>,
  district: string | null,
): ExpertFilters {
  const one = (key: string) => {
    const value = params[key];
    return ((Array.isArray(value) ? value[0] : value) ?? '').trim();
  };
  const city = one('city') || (district ?? '');
  return {
    type: findRole(one('type'))?.id ?? '',
    q: one('q').slice(0, MAX_EXPERT_SEARCH),
    city: city === EVERY_CITY ? '' : city,
  };
}

/** The address for a city. "Every city" has to be said, or the district fills in. */
export const expertCityParam = (city: string) => city || EVERY_CITY;

/**
 * What searching for these words changes. The server matches the saved terms
 * only, so a kind typed by any of its names becomes that kind.
 */
export function expertSearchChange(words: string): { q?: string; type?: string } {
  const typed = words.trim().toLowerCase();
  const kind = EXPERT_ROLES.find(({ label, one, term }) =>
    [label, one, term].some((name) => name.toLowerCase() === typed),
  );
  return kind ? { type: kind.id, q: undefined } : { q: words.trim() || undefined };
}

/** The page size is the server's own, twelve. */
export function expertQuery(filters: ExpertFilters, offset: number): string {
  // The server splits type and city at commas and refuses an empty part.
  const list = (value: string) =>
    value
      .split(',')
      .map((part) => part.trim())
      .filter(Boolean)
      .join(',');
  const role = findRole(filters.type);
  const pairs: [string, string][] = [
    ['type', role ? list(expertTerms(role).join(',')) : ''],
    ['city', list(filters.city)],
    ['q', filters.q],
  ];
  return [
    `offset=${offset}`,
    ...pairs
      .filter(([, value]) => value !== '')
      .map(([key, value]) => `${key}=${encodeURIComponent(value)}`),
  ].join('&');
}

export function expertsTitle(total: number, city: string): string {
  const count = `${total} ${total === 1 ? 'expert' : 'experts'}`;
  return city ? `${count} in ${city}` : count;
}

const lower = (words: readonly string[]) => new Set(words.map((word) => word.toLowerCase()));

/** The kinds of expert they chose to be, in the list's order. */
export function rolesOf(profile: ProfessionalProfile): ExpertRole[] {
  const chosen = lower([...profile.expertTypes, ...profile.specializations]);
  return EXPERT_ROLES.filter((role) => chosen.has(role.term.toLowerCase()));
}

/** Their kinds in words, then any expert type the list has no tile for. */
export function roleNames(profile: ProfessionalProfile): string[] {
  const listed = lower(EXPERT_ROLES.map((role) => role.term));
  return [
    ...rolesOf(profile).map((role) => role.one),
    ...profile.expertTypes.filter((type) => !listed.has(type.toLowerCase())),
  ];
}

/** What they typed besides their kinds. */
export function otherSpecializations(profile: ProfessionalProfile): string[] {
  const listed = lower(EXPERT_ROLES.map((role) => role.term));
  return profile.specializations.filter((word) => !listed.has(word.toLowerCase()));
}

/** "Kannada, Hindi and English" */
export function spoken(languages: readonly string[]): string {
  return languages.length > 1
    ? `${languages.slice(0, -1).join(', ')} and ${languages.at(-1)}`
    : (languages[0] ?? '');
}

export function expertPlace({ locality, city }: Pick<PublicProvider, 'locality' | 'city'>): string {
  return [locality, city].filter((part) => part.trim() !== '').join(', ');
}

/** An expert's page: the app's route is the website's path, so their links are the same. */
export function expertPath(listingCode: string): `/services/experts/${string}` {
  return `/services/experts/${encodeURIComponent(listingCode)}`;
}
