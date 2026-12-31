import type { MarketplaceIconName } from '../../shared/components/MarketplaceIcon';
import { expertFilters, providerFilters } from '@buybuild/contracts/trade-catalogue';
import { displayLabel, urlSlug } from '@buybuild/contracts/trade-labels';

/**
 * The Services home → group → results flow, built from the client's
 * catalogue (@buybuild/contracts/trade-catalogue). Labels there are the client's own
 * wording in capitals; this file only changes how they read on screen.
 * The filter ids and terms behind them are untouched, so a tile and the
 * matching filter checkbox are always the same choice.
 */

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

/** Whether a group has kinds to choose between, and so a page listing them. */
export const hasOwnPage = (group: DirectoryGroup) => specificOptions(group).length > 1;

/**
 * Where a tile goes. A group with nothing to choose between skips its own page
 * and opens the results straight away.
 */
export function groupHref(group: DirectoryGroup): string {
  if (!hasOwnPage(group)) {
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
