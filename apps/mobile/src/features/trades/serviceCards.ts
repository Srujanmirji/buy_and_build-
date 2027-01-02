import { expertFilters, providerFilters } from '@buybuild/contracts/trade-catalogue';
import { displayLabel, urlSlug } from '@buybuild/contracts/trade-labels';
// Type-only, so it is erased: the icons cannot load in a test.
import type { IconName } from '@/features/ui/Icon';
import { EXPERT_ROLES, expertTerms } from '../experts/expertRoles.ts';
import { findGroup, groupTarget, sectionName } from './catalogue.ts';

/** The website's Services cards: a section's categories, and the services each one opens to. */

export interface ServiceChoice {
  /** A trade page's address, or a kind of expert's id. */
  id: string;
  label: string;
  icon: IconName;
}

export interface ServiceCard {
  slug: string;
  name: string;
  icon: IconName;
  /** Opens the experts list, not a trade page. */
  isExpert: boolean;
  /** Empty when there is nothing to choose between: the card goes straight to its list. */
  choices: readonly ServiceChoice[];
  /** Where "All …" goes. */
  whole: string;
}

export interface ServiceCardSection {
  name: string;
  cards: readonly ServiceCard[];
}

/** The website's icon for a service, by the words in its name (`service-icons.ts` there). */
const ICONS: readonly (readonly [RegExp, IconName])[] = [
  [/mason|brick|demolition/i, 'bricks'],
  [/tile|floor|ceiling|stone/i, 'layers'],
  [/paint|clean|dust|mop/i, 'brush'],
  [/plumb|water|drain/i, 'water'],
  [/carpent|furniture|wood|repair|welder/i, 'wrench'],
  [/electric|wiring|solar|inverter/i, 'bolt'],
  [/engineer|architect|surveyor|planning|interior|vastu/i, 'ruler'],
  [/legal|tax|accountant|auditor/i, 'document'],
  [/labour|helper|care/i, 'people'],
  [/concrete|crane|excavat|digging|bar bender/i, 'crane'],
  [/security|safety|pest/i, 'shield'],
  [/travel|truck|moving/i, 'lorry'],
];

const serviceIcon = (label: string, fallback: IconName): IconName =>
  ICONS.find(([words]) => words.test(label))?.[1] ?? fallback;

type Niche = (typeof providerFilters)[number]['niches'][number];

/** A trade card: the website's words, over the app's own trade pages. */
function tradeCard(niche: Niche): ServiceCard[] {
  const group = findGroup(urlSlug(niche.heading));
  if (!group) return [];
  const services = niche.options.filter((option) => !option.all);
  const choices = group.kinds.map(({ slug, label: known }, index) => {
    const listed = services[index];
    const label = listed ? displayLabel(listed.label) : known;
    return { id: slug, label, icon: serviceIcon(label, group.icon) };
  });
  return [
    {
      slug: group.slug,
      name: group.name,
      icon: group.icon,
      isExpert: false,
      choices: choices.length > 1 ? choices : [],
      whole: groupTarget(group),
    },
  ];
}

/** The kinds of expert, each opening the experts list on that kind. */
const expertCard = (niche: Niche): ServiceCard => ({
  slug: urlSlug(niche.heading),
  name: displayLabel(niche.heading),
  icon: 'ruler',
  isExpert: true,
  choices: niche.options.flatMap((option) => {
    const role = option.all
      ? undefined
      : EXPERT_ROLES.find((each) => expertTerms(each) === option.terms);
    if (!role) return [];
    const label = displayLabel(option.label);
    return [{ id: role.id, label, icon: serviceIcon(label, 'ruler') }];
  }),
  whole: '',
});

const expertCards = (heading: string | null): ServiceCard[] =>
  expertFilters
    .filter((section) => section.heading === heading)
    .flatMap((section) => section.niches.map(expertCard));

/** The website's sections in its order, each ending with its experts. */
export const SERVICE_CARDS: readonly ServiceCardSection[] = providerFilters.map(
  ({ heading, niches }) => ({
    name: sectionName(heading),
    cards: [...niches.flatMap(tradeCard), ...expertCards(heading)],
  }),
);

/** The section the address asks for; one the app does not know asks for none. */
export function shownSections(name: string): readonly ServiceCardSection[] {
  const named = SERVICE_CARDS.filter((section) => section.name === name);
  return named.length > 0 ? named : SERVICE_CARDS;
}
