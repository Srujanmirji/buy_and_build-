import type { PublicListing } from '@buybuild/contracts/types';
import { formatArea, formatINR, listedAreaSqft } from '@buybuild/utils/formatters';
import { listingGroups } from '@buybuild/utils/listing-details';
import { listingFacts, OWNERSHIP } from '@buybuild/utils/listing-facts';
import { pgCharges, stayRules } from '@buybuild/utils/listing-highlights';
import { amenityLabel } from '@buybuild/utils/listing-form/amenities';
import { COMMERCIAL_TYPES } from '@buybuild/utils/listing-form/listing-request';
import { LAND_TYPES } from '@buybuild/utils/listing-form/listing-strength';
import { MANAGED_BY_OPTIONS } from '@buybuild/utils/listing-form/post-living';
import type { IconName } from '@/features/ui/Icon';
import { formatMemberSince, postedAgo } from '../../../lib/dates.ts';
import { inlineNote, type ContactState } from '../../reveals/contactState.ts';
import { cardTitle, homeName } from '../listingCard.ts';
import { dealLabel, detailFacts, furnishedItems, pricePerSqft, unavailableLabel } from '../listingDisplay.ts';
import { aboutFacts, headlineTiles, listingPapers, moreFacts } from '../listingPage.ts';
import { COMMERCIAL_TYPES as COMMERCIAL_SEARCH, EMPTY_FILTERS, PLOT_TYPES, type SearchFilters } from '../searchFilters.ts';

/**
 * What page 2 draws differently for each kind of property: the words, which
 * facts stand in which block, and what is left for "More details" below.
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

const SHORT_NAMES: Partial<Record<PublicListing['propertyType'], string>> = { plot: 'Plot', commercial_office: 'Office' };

export function pageTitle(listing: PublicListing): string {
  const short = SHORT_NAMES[listing.propertyType];
  if (!short) return cardTitle(listing);
  return [short, listing.localityPublic.trim() || listing.city.trim()].filter(Boolean).join(', ');
}

export function statusLabel(listing: PublicListing): string {
  return listing.isAvailable ? dealLabel(listing) : unavailableLabel(listing);
}

const POSTED_BY: Record<NonNullable<PublicListing['listedBy']>, string> = {
  owner: 'by the owner',
  agent: 'by an agent',
  builder: 'by the builder',
};

export function postedByLine(listing: PublicListing, now: Date): string {
  const by = listing.listedBy ? POSTED_BY[listing.listedBy] : null;
  const ago = postedAgo(listing.publishedAt, now);
  if (!by && !ago) return '';
  return [pageKind(listing) === 'sale' ? 'Listed' : 'Posted', by, ago].filter(Boolean).join(' ');
}

const squareFeet = (sqft: number) => formatArea(sqft).replace(' sq.ft', '');

/** Under the price in the footer. */
export function priceNote(listing: PublicListing, isRevealed: boolean): string {
  const kind = pageKind(listing);
  // With no rent given the price reads "Price on request", which is not "a month".
  if ((kind === 'pg' || listing.purpose === 'rent') && listing.monthlyRentPaise != null) {
    return kind === 'pg' ? 'a month, per bed' : 'a month';
  }
  const area = kind === 'land' ? listing.plotAreaSqft : kind === 'commercial' ? listedAreaSqft(listing) : null;
  if (area) return `${squareFeet(area)} sq ft`;
  return isRevealed ? homeName(listing) : 'Number is locked';
}

export interface HeadlineTile extends Fact {
  /** The wider tile. */
  isWide: boolean;
  /** Filled with the section's colour. */
  isStrong: boolean;
}

const MAINTENANCE: Record<NonNullable<PublicListing['maintenancePeriod']>, string> = {
  monthly: 'Maintenance a month',
  quarterly: 'Maintenance a quarter',
  half_yearly: 'Maintenance every 6 months',
  yearly: 'Maintenance a year',
  one_time: 'Maintenance, one time',
};

/** The tiles under the price, and a rental's two outlined money tiles. */
export function headline(listing: PublicListing): { tiles: HeadlineTile[]; money: Fact[] } {
  const kind = pageKind(listing);
  const wide = kind === 'land' ? 'Per sq ft' : 'Square feet';
  const tiles = headlineTiles(listing).map((tile) => ({
    ...tile,
    isWide: tile.label === wide,
    isStrong: tile.label === wide && kind !== 'rent',
  }));
  const isRental = listing.purpose === 'rent' && kind !== 'pg';
  const money: [string, number | null | undefined][] = [
    ['Deposit', listing.securityDepositPaise],
    [MAINTENANCE[listing.maintenancePeriod ?? 'monthly'], listing.maintenancePaise],
  ];
  return {
    tiles,
    money: isRental ? money.flatMap(([label, paise]) => (paise ? [{ label, value: formatINR(paise) }] : [])) : [],
  };
}

/** Who the words about the number name: whoever posted it. */
export const contactPoster = (listing: PublicListing) => listing.listedBy ?? 'owner';

/** What the card says before the number is shown. */
export function contactWords(state: ContactState, who: string): string {
  const shares = `Revealing shares your name and number with ${who}, so they can call you back.`;
  if (state.kind === 'loading') return shares;
  if (state.kind !== 'can_reveal' || state.isFree) return inlineNote(state, who, false);
  return `${shares} This uses 1 of your ${state.remaining} free ${state.remaining === 1 ? 'reveal' : 'reveals'}.`;
}

const ROLES: Record<NonNullable<PublicListing['listedBy']>, string> = { owner: 'Owner', agent: 'Agent', builder: 'Builder' };

export function ownerCard(listing: PublicListing): { name: string; initials: string; line: string } | null {
  const name = listing.sellerName?.trim();
  if (!name) return null;
  const since = formatMemberSince(listing.sellerSince)?.replace('Member since ', '');
  const role = listing.listedBy ? ROLES[listing.listedBy] : 'Member';
  const initials = name.split(/\s+/).slice(0, 2).map((word) => word.charAt(0)).join('').toUpperCase();
  return { name, initials, line: since ? `${role}, on Buy N Build since ${since}` : role };
}

/**
 * The card with the poster's name, when it is really on screen: a live, locked
 * page of someone else's that is not a sale, which is drawn without a name.
 */
export function lockedCard(listing: PublicListing, isOwn: boolean) {
  if (isOwn || !listing.isAvailable || pageKind(listing) === 'sale') return null;
  return ownerCard(listing);
}

/** The poster's own title, unless the page's name for the home already says it. */
export function ownTitle(listing: PublicListing): string | null {
  const title = listing.title.trim();
  return title && title.toLowerCase() !== pageTitle(listing).toLowerCase() ? title : null;
}

export function aboutTitle(listing: PublicListing): string {
  if (listing.propertyType === 'commercial_office') return 'About this office';
  if (listing.propertyType === 'commercial_shop') return 'About this shop';
  const names: Record<PageKind, string> = { pg: 'PG', land: 'plot', commercial: 'space', rent: 'home', sale: 'home' };
  return `About this ${names[pageKind(listing)]}`;
}

/** The yes-or-no rules of a rented home, one tile each. */
export function ruleTiles(listing: PublicListing): { icon: IconName; label: string }[] {
  if (listing.purpose !== 'rent' || listing.propertyType === 'pg') return [];
  const tenants = { family: 'Families', bachelor_men: 'Single men', bachelor_women: 'Single women', company: 'Company lease' };
  const answer = (value: boolean | null | undefined, icon: IconName, yes: string, no: string) =>
    value == null ? [] : [{ icon, label: value ? yes : no }];
  return [
    ...(listing.preferredTenants ?? []).map((kind) => ({ icon: 'people' as const, label: tenants[kind] })),
    ...answer(listing.petsAllowed, 'paw', 'Pets allowed', 'No pets'),
    ...answer(listing.nonVegAllowed, 'leaf', 'Non-veg allowed', 'Vegetarian only'),
  ];
}

const IN_TILES = new Set(['Who can rent', 'Pets', 'Non-veg cooking']);

/** A rental's rules as rows: all of a PG's, and those a home's tiles do not say. */
export function ruleRows(listing: PublicListing): Fact[] {
  const rows = stayRules(listing);
  return listing.propertyType === 'pg' ? rows : rows.filter((row) => !IN_TILES.has(row.label));
}

export function amenityNames(listing: PublicListing): string[] {
  const items = listing.furnishing === 'unfurnished' ? [] : furnishedItems(listing);
  return [...(listing.amenities ?? []).map((key) => amenityLabel(key) ?? key), ...items];
}

const posterOf = (listing: PublicListing) => listing.listedBy ?? 'poster';
const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);
const pick = (rows: readonly Fact[], ...wanted: string[]): Fact[] =>
  wanted.flatMap((label) => rows.filter((row) => row.label === label));
const given = (rows: [string, string | null | undefined][]): Fact[] =>
  rows.flatMap(([label, value]) => (value ? [{ label, value }] : []));
const yesNo = (value: boolean | null | undefined) => (value == null ? null : value ? 'Yes' : 'No');

/** The papers without "(as stated by the owner)" on each: the section says it once, or the label does. */
function plainPapers(listing: PublicListing): Fact[] {
  const suffix = ` (as stated by the ${posterOf(listing)})`;
  return listingPapers(listing).map((row) => ({ label: row.label, value: row.value.replace(suffix, '') }));
}

/** `detailFacts` prints the raw floor number, so the ground floor reads "0 of 4". */
const grounded = (rows: readonly Fact[]): Fact[] =>
  rows.map((row) => (row.label === 'Floor' ? { ...row, value: row.value.replace(/^0(?= of |$)/, 'Ground') } : row));

/** The card under "About this ...", in each drawing's order. */
export function aboutRows(listing: PublicListing): Fact[] {
  const kind = pageKind(listing);
  const details = grounded(detailFacts(listing));
  const papers = plainPapers(listing);
  const poster = posterOf(listing);
  if (kind === 'land') return [];
  if (kind === 'rent') return [...pick(details, 'Available', 'Furnishing', 'Floor'), ...pick(papers, 'Visits')];
  if (kind === 'pg') {
    const runBy = MANAGED_BY_OPTIONS.find((option) => option.value === listing.pgManagedBy)?.label;
    return [
      ...given([['Name of the PG', listing.pgName]]),
      ...(pgCharges(listing)?.rows ?? []),
      ...pick(details, 'Furnishing'),
      ...given([['The PG is run by', runBy]]),
    ];
  }
  if (kind === 'commercial') {
    return [
      ...pick(details, 'Furnishing'),
      ...pick(aboutFacts(listing), 'Parking', 'Facing'),
      ...given([
        ['Fire NOC certified', yesNo(listing.hasFireNoc)],
        ['Occupancy certificate', yesNo(listing.hasOccupancyCertificate)],
      ]),
    ];
  }
  const perSqft = pricePerSqft(listing)?.replace(' / sq.ft', '');
  const khata = pick(papers, 'Khata')[0]?.value;
  return [
    ...given([['Price per sq ft', perSqft]]),
    ...pick(aboutFacts(listing), 'Facing', 'Parking', 'Age'),
    ...given([[`Khata, as stated by the ${poster}`, khata]]),
    ...pick(papers, `${capital(poster)} says they have`, 'Visits'),
  ];
}

/** Whose word the papers are, naming only those that are in the card. */
function statedNote(listing: PublicListing, rows: readonly Fact[]): string | undefined {
  const khata = rows.some((row) => row.label === 'Khata');
  const papers = rows.some((row) => row.label.endsWith('says they have'));
  const rera = rows.some((row) => row.label.startsWith('RERA'));
  const names = [khata && 'khata', papers && 'papers', rera && 'RERA'].filter((name): name is string => name !== false);
  if (names.length === 0) return undefined;
  // The drawn wording without RERA puts the papers first.
  if (khata && papers && !rera) names.reverse();
  const what = names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names.slice(-1).join()}` : names.join();
  const verb = names.length > 1 || papers ? 'are' : 'is';
  return `${capital(what)} ${verb} as stated by the ${posterOf(listing)}.`;
}

/** "Visits and papers", which plots and commercial spaces have to themselves. */
export function visitsSection(listing: PublicListing): { note?: string; rows: Fact[] } | null {
  const kind = pageKind(listing);
  if (kind !== 'land' && kind !== 'commercial') return null;
  const ownership = kind === 'land' && listing.ownershipType ? OWNERSHIP[listing.ownershipType] : null;
  const rows = [...plainPapers(listing), ...given([['Ownership', ownership]])];
  return rows.length > 0 ? { note: statedNote(listing, rows), rows } : null;
}

/** A plot's services, beside the number of floors allowed. */
export function landRows(listing: PublicListing): Fact[] {
  const plot = listingGroups(listing).find((group) => group.id === 'plot')?.facts ?? [];
  return [...pick(plot, 'Electricity', 'Sewage'), ...pick(listingFacts(listing), 'Water supply')];
}

/** Labels a drawn block already answers under other words. */
const ANSWERED: Record<PageKind, readonly string[]> = {
  sale: ['Khata'],
  rent: ['Other costs'],
  pg: ['Other costs', 'Managed by', 'Food charges', 'Rent includes', 'Also allowed', 'Move-in charge', 'Electricity charge'],
  land: ['Other costs', 'Price per sq ft', 'Floors allowed', 'Electricity', 'Sewage', 'Water supply'],
  commercial: [
    'Other costs', 'Price per sq ft', 'Floor', 'Seats', 'Cabins', 'Meeting rooms', 'Passenger lifts', 'Service lifts',
    'Staircases', 'Private washrooms', 'Shared washrooms', 'Fire NOC', 'Occupancy certificate',
  ],
};

/** Everything the poster gave that no drawn block says, so nothing is lost. */
export function moreRows(listing: PublicListing, now: Date, hasOwnerCard: boolean): Fact[] {
  const kind = pageKind(listing);
  const visits = visitsSection(listing);
  const shown = new Set([
    ...[...aboutRows(listing), ...ruleRows(listing), ...(visits?.rows ?? []), ...headline(listing).tiles].map((row) => row.label),
    ...ANSWERED[kind],
    ...(hasOwnerCard ? ['Posted by', 'On Buy N Build since'] : []),
    // The line under the name says when it was posted.
    'Posted',
    // "For sale" is on the house tab, until the tab says "Sold".
    ...(listing.isAvailable ? ['Listed as'] : []),
  ]);
  const groups = listingGroups(listing).filter((group) => group.id !== 'price-details');
  const pool = [
    ...aboutFacts(listing),
    ...moreFacts(listing, now),
    ...groups.flatMap((group) => group.facts),
    ...(kind === 'land' || kind === 'commercial' ? [] : listingPapers(listing)),
  ];
  const rows = pool.filter((row) => {
    if (shown.has(row.label)) return false;
    shown.add(row.label);
    return true;
  });
  // The badge's words carry a middle dot, which page 2 does not use.
  return grounded(rows).map((row) => (row.label === 'Checked' ? { ...row, value: row.value.replace(' · ', ', ') } : row));
}

/** The search "See all" and "See similar homes" open: this city, and this kind where it has one. */
export function similarFilters(listing: PublicListing): SearchFilters {
  const kind = pageKind(listing);
  const propertyTypes: SearchFilters['propertyTypes'] =
    kind === 'pg' ? ['pg'] : kind === 'land' ? PLOT_TYPES : kind === 'commercial' ? COMMERCIAL_SEARCH : [];
  return { ...EMPTY_FILTERS, city: listing.city, propertyTypes };
}
