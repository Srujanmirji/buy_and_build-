import { canonicalServiceType } from '@buybuild/contracts/service-taxonomy';
import { providerFilters } from '@buybuild/contracts/trade-catalogue';
import { displayLabel, tradeNiches, tradeTerms, urlSlug } from '@buybuild/contracts/trade-labels';
// Type-only, so it is erased: the icons cannot load in a test.
import type { IconName } from '@/features/ui/Icon';
import { TRADES, findTrade } from './tradeList.ts';

/** The website's trade catalogue, as the app reads it. No list of trades is typed here. */

export interface Kind {
  /** The server's category slug. */
  slug: string;
  label: string;
}

export interface TradeGroup {
  /** The website's address for the group: "home-repairs". */
  slug: string;
  name: string;
  kinds: readonly Kind[];
  /** Every category the website asks for under "All" of this group. */
  terms: readonly string[];
  icon: IconName;
}

export interface TradeSection {
  name: string;
  groups: readonly TradeGroup[];
}

/** The website's icon for each group. */
const ICONS: Readonly<Record<string, IconName>> = {
  'construction-workers': 'people',
  'home-repairs': 'wrench',
  'construction-equipment': 'crane',
  'construction-contractors': 'building',
  'house-keeping-cleaning': 'home',
  'package-cleaning-services': 'box',
  'pest-control': 'shield',
  'domestic-help': 'user',
  'packers-and-movers': 'lorry',
  'appliance-and-electronics-repair': 'bolt',
  'appliance-sales-and-services': 'cart',
  'cable-and-internet-services': 'wifi',
  'security-cctv-sales-and-services': 'camera',
  // The app's `heart` is drawn as a bookmark.
  florist: 'leaf',
  photography: 'camera',
  lightings: 'bulb',
  'event-organisers': 'calendar',
  'banquet-halls': 'bank',
  'catering-services': 'star',
  decorators: 'brush',
  'sound-systems': 'headset',
  'beauty-makeover': 'star',
  'rent-and-hire': 'key',
  insurance: 'shield',
  'automobile-vehicle-services': 'lorry',
  'book-tickets': 'tag',
};

/** The twelve keep their own names; "Electrical contractors" still says it means contractors. */
function toKind(slug: string, catalogueLabel: string): Kind {
  const label = displayLabel(catalogueLabel);
  const one = findTrade(slug)?.one;
  return { slug, label: one && !label.endsWith('contractors') ? one : label };
}

function toGroup(niche: (typeof providerFilters)[number]['niches'][number]): TradeGroup {
  const slug = urlSlug(niche.heading);
  const choices = tradeNiches.find((each) => each.id === niche.id)?.choices ?? [];
  return {
    slug,
    name: displayLabel(niche.heading),
    kinds: choices.map((choice) => toKind(choice.term, choice.label)),
    terms: (niche.options.find((option) => option.all) ?? niche.options[0])?.terms ?? [],
    icon: ICONS[slug] ?? 'grid',
  };
}

/** One of the twelve the website lists only among experts (Architects): a category of its own all the same. */
const OUTSIDE: readonly TradeGroup[] = TRADES.filter(
  (trade) => !tradeTerms.includes(trade.code),
).map((trade) => ({
  slug: trade.code,
  name: trade.label,
  kinds: [{ slug: trade.code, label: trade.one }],
  terms: [trade.code],
  icon: trade.icon,
}));

/** The one section the website gives no heading reads "Other", as there. */
export const sectionName = (heading: string | null): string =>
  heading ? displayLabel(heading) : 'Other';

/** The website's sections in its order. */
function buildSections(): TradeSection[] {
  const sections = providerFilters.map(({ heading, niches }) => ({
    name: sectionName(heading),
    groups: niches.map(toGroup),
  }));
  sections[0]?.groups.push(...OUTSIDE);
  return sections;
}

export const TRADE_SECTIONS: readonly TradeSection[] = buildSections();

const GROUPS = TRADE_SECTIONS.flatMap((section) => section.groups);

export const findGroup = (slug: string): TradeGroup | undefined =>
  GROUPS.find((group) => group.slug === slug);

/** Every group a trade is listed in: an electrician is under workers, repairs and contractors. */
export function groupsWith(slug: string): TradeGroup[] {
  const canonical = canonicalServiceType(slug);
  return GROUPS.filter((group) => group.kinds.some((kind) => kind.slug === canonical));
}

/** The catalogue's words for a category, by any name the server knows it as. */
export function kindLabel(slug: string): string | undefined {
  const canonical = canonicalServiceType(slug);
  return groupsWith(canonical)[0]?.kinds.find((kind) => kind.slug === canonical)?.label;
}

/** The trade page of a whole group. With one category to ask for, that category's own page. */
export const groupTarget = (group: TradeGroup): string =>
  group.terms.length === 1 ? (group.terms[0] ?? group.slug) : group.slug;

/** What the server is asked for: a group's address stands for all of its categories. */
export const tradeCategories = (trade: string): string =>
  findGroup(trade)?.terms.join(',') ?? trade;

/** Whether a name holds the words, also when they are typed apart: "house keeping". */
function holds(name: string, words: string): boolean {
  const text = name.toLowerCase();
  return text.includes(words) || (/\s/.test(words) && text.includes(words.replace(/\s+/g, '')));
}

/** Kinds of work whose own name, or whose group's, holds the words. Each category once. */
export function findKinds(query: string): Kind[] {
  const words = query.trim().toLowerCase();
  if (words === '') return [];
  const found = new Map<string, Kind>();
  for (const group of GROUPS) {
    const isWholeGroup = holds(group.name, words);
    for (const kind of group.kinds) {
      if (found.has(kind.slug) || !(isWholeGroup || holds(kind.label, words))) continue;
      found.set(kind.slug, kind);
    }
  }
  return [...found.values()];
}

/**
 * What else a business of this trade can say it does: the rest of the groups its
 * trade is in (the server calls them sub-services of the same niche), each once.
 */
export function otherKinds(main: string): { name: string; kinds: Kind[] }[] {
  const seen = new Set([canonicalServiceType(main)]);
  return groupsWith(main).flatMap((group) => {
    const kinds = group.kinds.filter((kind) => !seen.has(kind.slug));
    for (const kind of kinds) seen.add(kind.slug);
    return kinds.length > 0 ? [{ name: group.name, kinds }] : [];
  });
}
