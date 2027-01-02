import type { PublicListing } from '@buybuild/contracts/types';
import { formatINR } from '@buybuild/utils/formatters';
import { formatArea } from '../../../lib/area.ts';
import { listingGroups } from '@buybuild/utils/listing-details';
import { listingFacts, OWNERSHIP, ratePerSqft } from '@buybuild/utils/listing-facts';
import { pgCharges, stayRules } from '@buybuild/utils/listing-highlights';
import { amenityLabel } from '@buybuild/utils/listing-form/amenities';
import { COMMERCIAL_TYPES } from '@buybuild/utils/listing-form/listing-request';
import { LAND_TYPES } from '@buybuild/utils/listing-form/listing-strength';
import { MANAGED_BY_OPTIONS } from '@buybuild/utils/listing-form/post-living';
import type { IconName } from '@/features/ui/Icon';
import { formatMemberSince, postedAgo } from '../../../lib/dates.ts';
import { LAST_FREE_REVEAL, inlineNote, type ContactState } from '../../reveals/contactState.ts';
import { cardTitle } from '../listingCard.ts';
import { detailFacts, furnishedItems, furnishingLabel, priceParts } from '../listingDisplay.ts';
import { aboutFacts, homeStats, listingPapers, moreFacts } from '../listingPage.ts';
import {
  COMMERCIAL_TYPES as COMMERCIAL_SEARCH,
  EMPTY_FILTERS,
  PLOT_TYPES,
  type SearchFilters,
} from '../searchFilters.ts';
import { itemIcon } from './itemIcons.ts';

/**
 * What page 4 draws differently for each kind of property: the words, which
 * facts stand in which card, and what is left for "More details" below.
 * No phone number ever reaches this file.
 */

export type PageKind = 'pg' | 'land' | 'commercial' | 'rent' | 'sale';

export interface Fact {
  label: string;
  value: string;
}

export function pageKind(listing: PublicListing): PageKind {
  if (listing.propertyType === 'pg') return 'pg';
  if (LAND_TYPES.has(listing.propertyType)) return 'land';
  if (COMMERCIAL_TYPES.has(listing.propertyType)) return 'commercial';
  return listing.purpose === 'rent' ? 'rent' : 'sale';
}

const SHORT_NAMES: Partial<Record<PublicListing['propertyType'], string>> = {
  plot: 'Plot',
  commercial_office: 'Office',
};

export function pageTitle(listing: PublicListing): string {
  const short = SHORT_NAMES[listing.propertyType];
  if (!short) return cardTitle(listing);
  return [short, listing.localityPublic.trim() || listing.city.trim()].filter(Boolean).join(', ');
}

/** Under the home's name: "Hubli 580023. Posted yesterday". */
export function placeLine(listing: PublicListing, now: Date): string {
  const place = [listing.city.trim(), listing.pincode].filter(Boolean).join(' ');
  const ago = postedAgo(listing.publishedAt, now);
  return [place, ago && `Posted ${ago}`].filter(Boolean).join('. ');
}

/** Only an owner is ever called verified, and only by us. */
export const isOwnerVerified = (listing: PublicListing) =>
  listing.listedBy === 'owner' && listing.postedByVerifiedOwner === true;

/** At the right of the price: "a month", "a bed, a month", "₹6,491 a sq ft". */
export function priceNote(listing: PublicListing): string | null {
  if (listing.purpose === 'rent') {
    if (listing.monthlyRentPaise == null) return null;
    return listing.propertyType === 'pg' ? 'a bed, a month' : 'a month';
  }
  const rate = ratePerSqft(listing);
  return rate ? `${formatINR(rate * 100)} a sq ft` : null;
}

export interface IconFact extends Fact {
  icon: IconName;
}

/** The figures under the price, in each drawing's order; only what the poster gave. */
export function keyFacts(listing: PublicListing): IconFact[] {
  const kind = pageKind(listing);
  if (kind === 'pg') return [];
  const possession =
    listing.possessionStatus &&
    { ready: 'Ready', under_construction: 'Being built' }[listing.possessionStatus];
  const pool: Fact[] = [
    ...homeStats(listing),
    ...grounded(detailFacts(listing)),
    ...aboutFacts(listing),
    ...listingGroups(listing).flatMap((group) => group.facts),
    ...given([['Possession', possession]]),
  ];
  const wanted: Record<Exclude<PageKind, 'pg'>, [string, IconName][]> = {
    sale: [
      ['Parking', 'car'],
      ['Facing', 'home'],
      ['Possession', 'clock'],
    ],
    rent: [
      ['Floor', 'floors'],
      ['Parking', 'car'],
      ['Available', 'calendar'],
    ],
    land: [
      ['Plot size', 'area'],
      ['Facing', 'home'],
      ['Road width', 'car'],
      ['Floors allowed', 'floors'],
      ['Open sides', 'grid'],
      ['Possession', 'clock'],
    ],
    commercial: [
      ['Seats', 'people'],
      ['Cabins', 'key'],
      ['Meeting rooms', 'message'],
      ['Floor', 'floors'],
      ['Parking', 'car'],
      ['Possession', 'clock'],
    ],
  };
  // One name for each: `detailFacts` says the plural even of one room, which would show it twice.
  const home: [string, IconName][] = [
    [listing.bedrooms === 1 ? 'Bedroom' : 'Bedrooms', 'bed'],
    [listing.bathrooms === 1 ? 'Bathroom' : 'Bathrooms', 'bath'],
    ['Square feet', 'area'],
  ];
  const rows = kind === 'sale' || kind === 'rent' ? [...home, ...wanted[kind]] : wanted[kind];
  return rows.flatMap(([label, icon]) => {
    const fact = pool.find((row) => row.label === label);
    return fact ? [{ ...fact, icon }] : [];
  });
}

const MAINTENANCE: Record<NonNullable<PublicListing['maintenancePeriod']>, string> = {
  monthly: 'Maintenance a month',
  quarterly: 'Maintenance a quarter',
  half_yearly: 'Maintenance every 6 months',
  yearly: 'Maintenance a year',
  one_time: 'Maintenance, one time',
};

/** The upkeep nobody has folded into the rent, by how often it is billed. */
function maintenanceRow(listing: PublicListing): Fact[] {
  const paise = listing.isMaintenanceIncluded ? null : listing.maintenancePaise;
  return paise
    ? [{ label: MAINTENANCE[listing.maintenancePeriod ?? 'monthly'], value: formatINR(paise) }]
    : [];
}

/**
 * What a tenant pays at the start, in whole paise. There is a total only when
 * every part of it is known to fall due then: a yearly charge might not.
 */
export function moveInCost(listing: PublicListing): { rows: Fact[]; total: string | null } | null {
  if (listing.purpose !== 'rent' || listing.propertyType === 'pg') return null;
  const { securityDepositPaise: deposit, monthlyRentPaise: rent } = listing;
  const maintenance = listing.isMaintenanceIncluded ? null : listing.maintenancePaise;
  const period = listing.maintenancePeriod ?? 'monthly';
  if (!deposit && !maintenance) return null;
  const isKnown = Boolean(deposit && rent && (!maintenance || period === 'monthly'));
  return {
    rows: [
      ...given([
        ['Deposit', deposit ? formatINR(deposit) : null],
        ['First month of rent', rent ? formatINR(rent) : null],
      ]),
      ...maintenanceRow(listing),
    ],
    total: isKnown ? formatINR((deposit ?? 0) + (rent ?? 0) + (maintenance ?? 0)) : null,
  };
}

/** What a shop or office for sale costs, when upkeep comes on top of its price. */
export function saleCost(listing: PublicListing): Fact[] {
  if (listing.purpose !== 'sale' || pageKind(listing) !== 'commercial') return [];
  const upkeep = maintenanceRow(listing);
  return upkeep.length > 0 && listing.salePricePaise != null
    ? [{ label: 'Price', value: priceParts(listing).amount }, ...upkeep]
    : [];
}

/** On a tag by the PG's name; nothing when anyone can stay. */
export function pgOnly(listing: PublicListing): string | null {
  if (listing.propertyType !== 'pg') return null;
  return { women: 'Women only', men: 'Men only', anyone: null }[listing.pgFor ?? 'anyone'];
}

/** Who the words about the number name: whoever posted it. */
export const contactPoster = (listing: PublicListing) => listing.listedBy ?? 'owner';

/** Over those words. A number seen before is not kept on the phone, but "locked" would be wrong. */
export const contactTitle = (state: ContactState): string =>
  state.kind === 'can_reveal' && state.isFree ? 'You have seen this number' : 'The number is locked';

/** What the card says before the number is shown. */
export function contactWords(state: ContactState, who: string): string {
  const shares = `Revealing shares your name and number with ${who}, so they can call you back.`;
  if (state.kind === 'loading') return shares;
  if (state.kind !== 'can_reveal' || state.isFree) return inlineNote(state, who, false);
  const cost = state.remaining === 1 ? LAST_FREE_REVEAL : `This uses 1 of your ${state.remaining} free reveals.`;
  return `${shares} ${cost}`;
}

const ROLES: Record<NonNullable<PublicListing['listedBy']>, string> = {
  owner: 'Owner',
  agent: 'Agent',
  builder: 'Builder',
};

export function ownerCard(
  listing: PublicListing,
): { name: string; initials: string; line: string } | null {
  const name = listing.sellerName?.trim();
  if (!name) return null;
  const since = formatMemberSince(listing.sellerSince)?.replace('Member since ', '');
  const role = listing.listedBy ? ROLES[listing.listedBy] : 'Member';
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word.charAt(0))
    .join('')
    .toUpperCase();
  return { name, initials, line: since ? `${role}, on Buy N Build since ${since}` : role };
}

/** The poster's own title, unless the page's name for the home already says it. */
export function ownTitle(listing: PublicListing): string | null {
  const title = listing.title.trim();
  return title && title.toLowerCase() !== pageTitle(listing).toLowerCase() ? title : null;
}

export function aboutTitle(listing: PublicListing): string {
  if (listing.propertyType === 'commercial_office') return 'About this office';
  if (listing.propertyType === 'commercial_shop') return 'About this shop';
  const names: Record<PageKind, string> = {
    pg: 'PG',
    land: 'plot',
    commercial: 'space',
    rent: 'home',
    sale: 'home',
  };
  return `About this ${names[pageKind(listing)]}`;
}

const TENANTS = {
  family: 'Families',
  bachelor_men: 'Single men',
  bachelor_women: 'Single women',
  company: 'Company lease',
};

/** Who a rented home is for, as tags; a PG says it in its name. */
export function tenantNames(listing: PublicListing): string[] {
  if (listing.purpose !== 'rent') return [];
  return [...new Set(listing.preferredTenants ?? [])].map((kind) => TENANTS[kind]);
}

export interface RuleMark {
  icon: IconName;
  label: string;
  isAllowed: boolean;
}

/** A PG's rules that are a yes or a no, and its gate, each on a line of its own. */
export function ruleMarks(listing: PublicListing): RuleMark[] {
  if (listing.propertyType !== 'pg') return [];
  const answer = (value: boolean | null | undefined, yes: string, no: string): RuleMark[] =>
    value == null
      ? []
      : [{ icon: value ? 'check' : 'block', label: value ? yes : no, isAllowed: value }];
  const gate = stayRules(listing).find((row) => row.label === 'Gate closes at')?.value;
  return [
    ...(gate ? [{ icon: 'clock' as const, label: `Gate closes at ${gate}`, isAllowed: true }] : []),
    ...answer(listing.guestsAllowed, 'Overnight guests allowed', 'No overnight guests'),
    ...answer(listing.petsAllowed, 'Pets allowed', 'No pets'),
    ...answer(listing.nonVegAllowed, 'Non-veg cooking allowed', 'No non-veg cooking'),
  ];
}

const AS_MARKS = new Set(['Gate closes at', 'Overnight guests', 'Pets', 'Non-veg cooking']);

/** A rental's rules as rows: those its tags and marks do not say. */
export function ruleRows(listing: PublicListing): Fact[] {
  const isPg = listing.propertyType === 'pg';
  return stayRules(listing).filter(
    (row) => row.label !== 'Who can rent' && !(isPg && AS_MARKS.has(row.label)),
  );
}

/** What stays in the home, under its furnishing; only a rental is drawn with that word alone. */
export function staysInHome(
  listing: PublicListing,
): { title: string | null; items: string[] } | null {
  const items = listing.furnishing === 'unfurnished' ? [] : furnishedItems(listing);
  const title = pageKind(listing) === 'rent' ? furnishingLabel(listing) : null;
  return items.length > 0 || title ? { title, items } : null;
}

export function amenityNames(listing: PublicListing): string[] {
  return (listing.amenities ?? []).map((key) => amenityLabel(key) ?? key);
}

const posterOf = (listing: PublicListing) => listing.listedBy ?? 'poster';
const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
const pick = (rows: readonly Fact[], ...wanted: string[]): Fact[] =>
  wanted.flatMap((label) => rows.filter((row) => row.label === label));
const given = (rows: [string, string | null | undefined][]): Fact[] =>
  rows.flatMap(([label, value]) => (value ? [{ label, value }] : []));
/** The papers without "(as stated by the owner)" on each: the section says it once, or the label does. */
function plainPapers(listing: PublicListing): Fact[] {
  const suffix = ` (as stated by the ${posterOf(listing)})`;
  return listingPapers(listing).map((row) => ({
    label: row.label,
    value: row.value.replace(suffix, ''),
  }));
}

/** `detailFacts` prints the raw floor number, so the ground floor reads "0 of 4". */
const grounded = (rows: readonly Fact[]): Fact[] =>
  rows.map((row) =>
    row.label === 'Floor' ? { ...row, value: row.value.replace(/^0(?= of |$)/, 'Ground') } : row,
  );

/** A PG's money beside its rooms, and what it says about its food. */
export function pgRows(listing: PublicListing): { money: Fact[]; food: Fact[] } {
  const rows = pgCharges(listing)?.rows ?? [];
  const facts = listingGroups(listing).find((group) => group.id === 'pg')?.facts ?? [];
  return {
    money: pick(rows, 'Deposit', 'Move-in charge', 'Electricity charge'),
    food: [...pick(rows, 'Meals', 'Food charges'), ...pick(facts, 'Weekend meals')],
  };
}

/** Under "About this PG": its name and who runs it. The other kinds have cards for their facts. */
export function aboutRows(listing: PublicListing): Fact[] {
  if (listing.propertyType !== 'pg') return [];
  const runBy = MANAGED_BY_OPTIONS.find((option) => option.value === listing.pgManagedBy)?.label;
  return given([
    ['Name of the PG', listing.pgName],
    ['Furnishing', furnishingLabel(listing)],
    ['The PG is run by', runBy],
  ]);
}

/** A commercial space's own cards; one with nothing in it is left out. */
export function spaceSections(listing: PublicListing): { title: string; rows: Fact[] }[] {
  if (pageKind(listing) !== 'commercial') return [];
  const facts = listingGroups(listing).find((group) => group.id === 'commercial')?.facts ?? [];
  const sqft = (area: number | null | undefined) => (area ? formatArea(area) : null);
  const inside =
    { commercial_office: 'office', commercial_shop: 'shop' }[listing.propertyType as string] ??
    'space';
  return [
    {
      title: `Inside the ${inside}`,
      rows: [
        ...given([
          ['Built-up area', sqft(listing.builtUpAreaSqft)],
          ['Super built-up area', sqft(listing.superBuiltUpAreaSqft)],
          ['Carpet area', sqft(listing.carpetAreaSqft)],
        ]),
        ...pick(facts, 'Private washrooms', 'Shared washrooms', 'Pantry'),
        ...given([['Furnishing', furnishingLabel(listing)]]),
        ...pick(facts, 'Entrance width', 'Ceiling height'),
      ],
    },
    {
      title: 'The building',
      rows: pick(
        facts,
        'Building type',
        'Passenger lifts',
        'Service lifts',
        'Staircases',
        'DG / UPS included',
        'Manager on site',
      ),
    },
    { title: 'Safety', rows: pick(facts, 'Fire NOC', 'Occupancy certificate') },
  ].filter((section) => section.rows.length > 0);
}

/** Whose word the papers are, naming only those that are in the card. */
function statedNote(listing: PublicListing, rows: readonly Fact[]): string | undefined {
  const khata = rows.some((row) => row.label === 'Khata');
  const papers = rows.some((row) => row.label.endsWith('says they have'));
  const rera = rows.some((row) => row.label.startsWith('RERA'));
  const names = [khata && 'khata', papers && 'papers', rera && 'RERA'].filter(
    (name): name is string => name !== false,
  );
  if (names.length === 0) return undefined;
  // The drawn wording without RERA puts the papers first.
  if (khata && papers && !rera) names.reverse();
  const what =
    names.length > 1
      ? `${names.slice(0, -1).join(', ')} and ${names.slice(-1).join()}`
      : names.join();
  const verb = names.length > 1 || papers ? 'are' : 'is';
  return `${capital(what)} ${verb} as stated by the ${posterOf(listing)}.`;
}

/** "Visits and papers", in a card of their own. */
export function visitsSection(
  listing: PublicListing,
): { title: string; note?: string; rows: Fact[] } | null {
  const ownership =
    pageKind(listing) === 'land' && listing.ownershipType ? OWNERSHIP[listing.ownershipType] : null;
  const rows = [...plainPapers(listing), ...given([['Ownership', ownership]])];
  if (rows.length === 0) return null;
  const hasPapers = rows.some((row) => row.label !== 'Visits');
  const hasVisits = rows.some((row) => row.label === 'Visits');
  const title = hasPapers ? (hasVisits ? 'Visits and papers' : 'Papers') : 'Visits';
  return { title, note: statedNote(listing, rows), rows };
}

/** What a plot is connected to. */
export function landServices(listing: PublicListing): IconFact[] {
  const plot = listingGroups(listing).find((group) => group.id === 'plot')?.facts ?? [];
  return [
    ...pick(plot, 'Electricity', 'Sewage'),
    ...pick(listingFacts(listing), 'Water supply'),
  ].map((fact) => ({
    ...fact,
    icon: itemIcon(fact.label),
  }));
}

/** Labels a card already answers under other words. */
const ANSWERED: Record<PageKind, readonly string[]> = {
  sale: ['Price per sq ft'],
  rent: ['Furnishing', 'Who can rent'],
  pg: [
    'Managed by',
    'Food charges',
    'Rent includes',
    'Also allowed',
    'Move-in charge',
    'Electricity charge',
    'Who can rent',
  ],
  land: ['Price per sq ft', 'Electricity', 'Sewage', 'Water supply'],
  commercial: ['Price per sq ft'],
};

/** Everything the poster gave that no card says, so nothing is lost. */
export function moreRows(listing: PublicListing, now: Date, hasPosterCard: boolean): Fact[] {
  const kind = pageKind(listing);
  const { money, food } = pgRows(listing);
  const cards = [
    ...keyFacts(listing),
    ...aboutRows(listing),
    ...ruleRows(listing),
    ...money,
    ...food,
    ...spaceSections(listing).flatMap((section) => section.rows),
    ...(visitsSection(listing)?.rows ?? []),
  ];
  const shown = new Set([
    ...cards.map((row) => row.label),
    ...ANSWERED[kind],
    ...(hasPosterCard ? ['Posted by', 'On Buy N Build since'] : []),
    // The deposit has a card, and maintenance a row of its own.
    'Other costs',
    // The line under the name says when, and the tag beside it who was checked.
    'Posted',
    'Checked',
  ]);
  const groups = listingGroups(listing).filter((group) => group.id !== 'price-details');
  const pool = [
    ...(moveInCost(listing) || saleCost(listing).length > 0 ? [] : maintenanceRow(listing)),
    ...aboutFacts(listing),
    ...moreFacts(listing, now),
    ...groups.flatMap((group) => group.facts),
  ];
  return grounded(
    pool.filter((row) => {
      if (shown.has(row.label)) return false;
      shown.add(row.label);
      return true;
    }),
  );
}

/** The search "See all" and "See similar homes" open: this city, and this kind where it has one. */
export function similarFilters(listing: PublicListing): SearchFilters {
  const kind = pageKind(listing);
  const propertyTypes: SearchFilters['propertyTypes'] =
    kind === 'pg'
      ? ['pg']
      : kind === 'land'
        ? PLOT_TYPES
        : kind === 'commercial'
          ? COMMERCIAL_SEARCH
          : [];
  return { ...EMPTY_FILTERS, city: listing.city, propertyTypes };
}
