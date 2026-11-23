import type { MarketplaceIconName } from '../../shared/components/MarketplaceIcon';
import { expertFilters, providerFilters } from './directory-catalogue';

/**
 * The Services home → group → results flow, built from the client's
 * catalogue (directory-catalogue.ts). Labels there are the client's own
 * wording in capitals; this file only changes how they read on screen.
 * The filter ids and terms behind them are untouched, so a tile and the
 * matching filter checkbox are always the same choice.
 */

/** Spelling fixes for the client sheet. On-screen text only. */
const FIXES: readonly [RegExp, string][] = [
  [/ELECRTICIAN/g, 'ELECTRICIAN'],
  [/DOMESTIIC/g, 'DOMESTIC'],
  [/BEUTY/g, 'BEAUTY'],
  [/TECHNITIAN/g, 'TECHNICIAN'],
  [/\bOWEN\b/g, 'OVEN'],
  [/CARPENTARY/g, 'CARPENTRY'],
  [/PARTIONS/g, 'PARTITIONS'],
  [/PAVOUR/g, 'PAVER'],
  [/EQUIPMENTS/g, 'EQUIPMENT'],
  [/\s+MULTI OPTIONAL$/, ''],
  [/\s{2,}/g, ' '],
];

/** Words that stay in capitals when the rest is title-cased. */
const ACRONYMS = new Set(['AC', 'TV', 'CCTV', 'POP', '2D', '3D', 'B2B', 'HVAC']);
const SMALL_WORDS = new Set(['and', 'or', 'with', 'for', 'of', 'in', 'the', 'a']);

/** "WIRING & ELECRTICIAN" → "Wiring & Electrician". "B2B" → "For offices and shops". */
export function displayLabel(raw: string): string {
  let text = raw.trim();
  for (const [pattern, replacement] of FIXES) text = text.replace(pattern, replacement);
  if (text === 'B2B') return 'For offices and shops';
  if (text === 'CCTV B2B') return 'CCTV for offices and shops';
  return text
    .split(' ')
    .map((word, index) => {
      if (ACRONYMS.has(word)) return word;
      const lower = word.toLowerCase();
      if (index > 0 && SMALL_WORDS.has(lower)) return lower;
      return lower.replace(
        /(^|[-/(])([a-z])/g,
        (_, before: string, letter: string) => before + letter.toUpperCase(),
      );
    })
    .join(' ');
}

/** "Security, CCTV Sales and Services" → "security-cctv-sales-and-services". */
export function urlSlug(label: string): string {
  return displayLabel(label)
    .toLowerCase()
    .replaceAll('&', ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
}

const GROUP_ICONS: Record<string, MarketplaceIconName> = {
  'construction-workers': 'users',
  'home-repairs': 'tool',
  'construction-equipment': 'crane',
  'construction-contractors': 'building',
  'expert-consultants': 'ruler',
  'house-keeping-cleaning': 'home',
  'package-cleaning-services': 'box',
  'pest-control': 'shield',
  'domestic-help': 'user',
  'packers-and-movers': 'truck',
  'appliance-and-electronics-repair': 'zap',
  'appliance-sales-and-services': 'cart',
  'cable-and-internet-services': 'wifi',
  'security-cctv-sales-and-services': 'camera',
  florist: 'heart',
  photography: 'camera',
  lightings: 'bulb',
  'event-organisers': 'calendar',
  'banquet-halls': 'bank',
  'catering-services': 'star',
  decorators: 'brush',
  'sound-systems': 'headset',
  'beauty-makeover': 'star',
  'rent-and-hire': 'key',
  insurance: 'shield-check',
  'automobile-vehicle-services': 'truck',
  'book-tickets': 'tag',
};

export type GroupOption = {
  /** The filter id the results page reads from `serviceFilter`. */
  id: string;
  label: string;
  all: boolean;
  /** Category ids behind the option, for the provider counts. */
  terms: readonly string[];
};

export type DirectoryGroup = {
  section: string;
  sectionSlug: string;
  heading: string;
  slug: string;
  icon: MarketplaceIconName;
  /** Expert groups open the expert directory instead of the provider one. */
  expert: boolean;
  options: readonly GroupOption[];
};

export type DirectorySection = { heading: string; slug: string; groups: DirectoryGroup[] };

function toGroups(
  catalogue: typeof providerFilters,
  expert: boolean,
): { section: string; groups: DirectoryGroup[] }[] {
  return catalogue.map((section) => {
    const sectionHeading = section.heading ? displayLabel(section.heading) : 'More';
    return {
      section: sectionHeading,
      groups: section.niches.map((niche) => {
        const heading = displayLabel(niche.heading);
        const slug = urlSlug(niche.heading);
        return {
          section: sectionHeading,
          sectionSlug: urlSlug(sectionHeading),
          heading,
          slug,
          icon: GROUP_ICONS[slug] ?? 'grid',
          expert,
          options: niche.options.map((option) => ({
            id: option.id,
            label: option.all ? `All ${heading.toLowerCase()}` : displayLabel(option.label),
            all: option.all,
            terms: option.terms,
          })),
        };
      }),
    };
  });
}

/** Sections in the client's order, with the expert group shown inside Build and Repair. */
export const directorySections: DirectorySection[] = (() => {
  const sections = toGroups(providerFilters, false);
  for (const expertSection of toGroups(expertFilters, true)) {
    const home = sections.find((section) => section.section === expertSection.section);
    if (home) home.groups.push(...expertSection.groups);
    else sections.push(expertSection);
  }
  return sections.map((section) => ({
    heading: section.section,
    slug: urlSlug(section.section),
    groups: section.groups,
  }));
})();

const allGroups = directorySections.flatMap((section) => section.groups);

export function findGroup(sectionSlug: string | undefined, groupSlug: string | undefined) {
  return allGroups.find((group) => group.sectionSlug === sectionSlug && group.slug === groupSlug);
}

/** The results page for one option of a group. */
export function resultsHref(group: DirectoryGroup, option: GroupOption): string {
  return `${group.expert ? '/services/experts' : '/services'}?serviceFilter=${encodeURIComponent(option.id)}`;
}

/** The options worth choosing between — everything except "All …". */
export const specificOptions = (group: DirectoryGroup) =>
  group.options.filter((option) => !option.all);

/**
 * Where a tile goes. A group with nothing to choose between skips its own page
 * and opens the results straight away.
 */
export function groupHref(group: DirectoryGroup): string {
  const specific = specificOptions(group);
  if (specific.length <= 1) {
    const target = group.options.find((option) => option.all) ?? group.options[0];
    if (target) return resultsHref(group, target);
  }
  return `/services/${group.sectionSlug}/${group.slug}`;
}

/** The group and option a single `serviceFilter` id belongs to, for the results trail. */
export function findOption(filterId: string) {
  for (const group of allGroups) {
    const option = group.options.find((candidate) => candidate.id === filterId);
    if (option) return { group, option };
  }
  return null;
}
