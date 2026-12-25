import { canonicalServiceType } from '@buybuild/contracts/service-taxonomy';
import { providerFilters } from '@buybuild/contracts/trade-catalogue';
import { displayLabel, tradeNiches, tradeTerms, urlSlug } from '@buybuild/contracts/trade-labels';
// Type-only, so both are erased: the icons and pictures cannot load in a test.
import type { IconName } from '@/features/ui/Icon';
import type { PictureName } from '@/features/ui/pictures';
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
  pictureName: PictureName | null;
}

export interface TradeSection {
  name: string;
  groups: readonly TradeGroup[];
}

/** How each group is drawn: a bundled picture where one shows its kind of work, an icon where none does. */
const LOOKS: Readonly<Record<string, readonly [IconName, PictureName?]>> = {
  'construction-workers': ['people', 'steelWork'],
  'home-repairs': ['wrench', 'carpenters'],
  'construction-equipment': ['hardware', 'concrete'],
  'construction-contractors': ['building', 'contractors'],
  'house-keeping-cleaning': ['broom'],
  'package-cleaning-services': ['cleaning'],
  'pest-control': ['shield'],
  'domestic-help': ['user'],
  'packers-and-movers': ['box', 'packers_and_movers'],
  'appliance-and-electronics-repair': ['washingMachine', 'hvac'],
  'appliance-sales-and-services': ['tv'],
  'cable-and-internet-services': ['wifi'],
  'security-cctv-sales-and-services': ['cctv', 'cctv_networking'],
  florist: ['leaf'],
  photography: ['camera'],
  lightings: ['bulb'],
  'event-organisers': ['people'],
  'banquet-halls': ['building'],
  'catering-services': ['meals'],
  decorators: ['pencil'],
  'sound-systems': ['bell'],
  'beauty-makeover': ['heart'],
  'rent-and-hire': ['key'],
  insurance: ['shield'],
  'automobile-vehicle-services': ['car'],
  'book-tickets': ['tag'],
};

const ACRONYMS = new Set(['AC', 'TV', 'CCTV', 'POP', '2D', '3D', 'B2B', 'HVAC']);

/** "BOREWELL / PUMP REPAIR" → "Borewell / pump repair", with the website's spelling fixes. */
export function sentenceCase(raw: string): string {
  const words = displayLabel(raw)
    .split(' ')
    .map((word) => (ACRONYMS.has(word) ? word : word.toLowerCase()))
    .join(' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** The twelve keep their own names; "Electrical contractors" still says it means contractors. */
function toKind(slug: string, catalogueLabel: string): Kind {
  const label = sentenceCase(catalogueLabel.toUpperCase());
  const one = findTrade(slug)?.one;
  return { slug, label: one && !label.endsWith('contractors') ? one : label };
}

function toGroup(niche: (typeof providerFilters)[number]['niches'][number]): TradeGroup {
  const slug = urlSlug(niche.heading);
  const [icon, pictureName = null] = LOOKS[slug] ?? ['wrench'];
  const choices = tradeNiches.find((each) => each.id === niche.id)?.choices ?? [];
  return {
    slug,
    name: sentenceCase(niche.heading),
    kinds: choices.map((choice) => toKind(choice.term, choice.label)),
    terms: (niche.options.find((option) => option.all) ?? niche.options[0])?.terms ?? [],
    icon,
    pictureName,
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
  pictureName: trade.pictureName,
}));

/** The website's sections in its order, the two loose groups joined to the last as page 2 draws them. */
function buildSections(): TradeSection[] {
  const sections: { name: string; groups: TradeGroup[] }[] = [];
  for (const section of providerFilters) {
    const groups = section.niches.map(toGroup);
    const last = sections.at(-1);
    if (section.heading) sections.push({ name: sentenceCase(section.heading), groups });
    else if (last) {
      last.name = `${last.name} and more`;
      last.groups.push(...groups);
    }
  }
  sections[0]?.groups.push(...OUTSIDE);
  return sections;
}

export const TRADE_SECTIONS: readonly TradeSection[] = buildSections();

/** The section the address asks for; one the app does not know asks for none. */
export function shownSections(name: string): readonly TradeSection[] {
  const named = TRADE_SECTIONS.filter((section) => section.name === name);
  return named.length > 0 ? named : TRADE_SECTIONS;
}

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

/** Kinds of work whose own name, or whose group's, holds the words. Each category once. */
export function findKinds(query: string): Kind[] {
  const words = query.trim().toLowerCase();
  if (words === '') return [];
  const found = new Map<string, Kind>();
  for (const group of GROUPS) {
    const isWholeGroup = group.name.toLowerCase().includes(words);
    for (const kind of group.kinds) {
      if (found.has(kind.slug) || !(isWholeGroup || kind.label.toLowerCase().includes(words)))
        continue;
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
