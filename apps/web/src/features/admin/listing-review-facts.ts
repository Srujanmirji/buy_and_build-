import type { ModerationQueueItem, PublicListing } from '@buybuild/contracts/types';
import { formatINR } from '@buybuild/utils/formatters';
import { humanise, listingFacts, type ListingFact } from '../../shared/lib/listing-facts';

/** One headed block of the review card. */
export interface FactGroup {
  title: string;
  rows: ListingFact[];
}

type Details = PublicListing;
type Value = string | number | boolean | readonly unknown[] | null | undefined;
type Kind = 'text' | 'enum' | 'list' | 'yesNo' | 'count' | 'feet' | 'paise' | 'percent' | 'date';
type Row = readonly [label: string, key: keyof Details, kind: Kind];

/** Says only what was given: an empty list, a blank or a missing value is no row. */
function say(value: Value, kind: Kind): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (Array.isArray(value)) {
    return value.length === 0 ? null : value.map((item) => humanise(String(item))).join(', ');
  }
  switch (kind) {
    case 'yesNo':
      return value ? 'Yes' : 'No';
    case 'enum':
      return humanise(String(value));
    case 'feet':
      return `${value} ft`;
    case 'paise':
      return typeof value === 'number' ? formatINR(value) : null;
    case 'percent':
      return typeof value === 'number' ? `${value / 100}%` : null;
    case 'date':
      return new Date(String(value)).toLocaleDateString('en-IN');
    default:
      return String(value);
  }
}

const rowsOf = (details: Details, spec: readonly Row[]): ListingFact[] =>
  spec.flatMap(([label, key, kind]) => {
    const value = say(details[key] as Value, kind);
    return value === null ? [] : [{ label, value }];
  });

const PLACE: readonly Row[] = [
  ['Sub-locality', 'subLocality', 'text'],
  ['Landmark', 'landmark', 'text'],
  ['Tower or block', 'towerName', 'text'],
  ['Project', 'projectName', 'text'],
  ['How to reach', 'directions', 'text'],
  ['New or resale', 'transactionType', 'enum'],
  ['Rent or lease', 'rentMode', 'enum'],
  ['Occupancy', 'occupancy', 'enum'],
  ['Area measured in', 'areaUnit', 'enum'],
];

const HOME: readonly Row[] = [
  ['Bedrooms', 'bedrooms', 'count'],
  ['Bathrooms', 'bathrooms', 'count'],
  ['Built-up area (sq ft)', 'builtUpAreaSqft', 'count'],
  ['Flooring', 'flooring', 'list'],
  ['Kitchen', 'kitchenType', 'enum'],
  ['Condition', 'currentCondition', 'enum'],
  ['Construction', 'constructionTypes', 'list'],
  ['Amenities', 'amenities', 'list'],
];

const COMMERCIAL: readonly Row[] = [
  ['Zone', 'zoneType', 'enum'],
  ['Location hub', 'locationHub', 'enum'],
  ['Building', 'buildingType', 'enum'],
  ['Seats from', 'seatsMin', 'count'],
  ['Seats up to', 'seatsMax', 'count'],
  ['Cabins', 'cabins', 'count'],
  ['Meeting rooms', 'meetingRooms', 'count'],
  ['Passenger lifts', 'passengerLifts', 'count'],
  ['Service lifts', 'serviceLifts', 'count'],
  ['Staircases', 'staircases', 'count'],
  ['Private washrooms', 'privateWashrooms', 'count'],
  ['Shared washrooms', 'sharedWashrooms', 'count'],
  ['Pantry', 'pantry', 'enum'],
  ['Entrance width', 'entranceWidthFt', 'feet'],
  ['Ceiling height', 'ceilingHeightFt', 'feet'],
  ['Located near', 'locatedNear', 'list'],
  ['Ideal for', 'idealFor', 'list'],
  ['Current business', 'currentBusiness', 'list'],
  ['Fire NOC', 'hasFireNoc', 'yesNo'],
  ['Occupancy certificate', 'hasOccupancyCertificate', 'yesNo'],
  ['Pre-leased', 'isPreLeased', 'yesNo'],
  ['DG or UPS included', 'isDgUpsIncluded', 'yesNo'],
  ['Manager on site', 'isManagerOnSite', 'yesNo'],
  ['Corner property', 'isCornerProperty', 'yesNo'],
  ['Main road facing', 'isMainRoadFacing', 'yesNo'],
  ['Will modify interiors', 'willModifyInteriors', 'yesNo'],
  ['Electricity', 'electricityConnection', 'enum'],
];

const PLOT: readonly Row[] = [
  ['Plot length', 'plotLengthFt', 'feet'],
  ['Plot breadth', 'plotBreadthFt', 'feet'],
  ['Road width', 'roadWidthFt', 'feet'],
  ['Open sides', 'openSides', 'count'],
  ['Floors allowed', 'floorsAllowed', 'count'],
  ['Sewage', 'sewage', 'enum'],
  ['Lease term (years)', 'leaseDurationYears', 'count'],
  ['Lease years left', 'leaseYearsRemaining', 'count'],
];

const PG: readonly Row[] = [
  ['Managed by', 'pgManagedBy', 'enum'],
  ['Total beds', 'pgTotalBeds', 'count'],
  ['Notice (days)', 'pgNoticeDays', 'count'],
  ['Lock-in (days)', 'pgLockInDays', 'count'],
  ['Food charges', 'foodCharges', 'enum'],
  ['Food charge', 'foodChargePaise', 'paise'],
  ['Weekend meals', 'weekendMeals', 'list'],
  ['Rent includes', 'pgRentIncludes', 'list'],
  ['Common areas', 'commonAreas', 'list'],
  ['Allowed in the house', 'allowedInHouse', 'list'],
  ['Services', 'pgServices', 'list'],
  ['Move-in charge', 'moveInChargePaise', 'paise'],
  ['Electricity charge', 'electricityChargePaise', 'paise'],
];

const FLATMATE: readonly Row[] = [
  ['Room', 'flatmateRoomType', 'enum'],
  ['Room features', 'flatmateRoomFeatures', 'list'],
];

const RENT_TERMS: readonly Row[] = [
  ['Security deposit', 'securityDepositPaise', 'paise'],
  ['Deposit negotiable', 'isDepositNegotiable', 'yesNo'],
  ['Maintenance', 'maintenancePaise', 'paise'],
  ['Maintenance paid', 'maintenancePeriod', 'enum'],
  ['Maintenance included in rent', 'isMaintenanceIncluded', 'yesNo'],
  ['Utilities included', 'utilitiesIncluded', 'list'],
  ['Available from', 'availableFrom', 'date'],
  ['Lock-in (months)', 'lockInMonths', 'count'],
  ['Notice (months)', 'noticeMonths', 'count'],
  ['Preferred tenants', 'preferredTenants', 'list'],
  ['Non-veg allowed', 'nonVegAllowed', 'yesNo'],
  ['Pets allowed', 'petsAllowed', 'yesNo'],
  ['Painting charges', 'paintingCharges', 'enum'],
  ['Current lease rent', 'currentLeaseRentPaise', 'paise'],
  ['Rent escalation a year', 'rentEscalationBp', 'percent'],
  ['Offers', 'rentOffers', 'list'],
];

const PRICE: readonly Row[] = [
  ['Price shown as', 'priceDisplay', 'enum'],
  ['Negotiable', 'isPriceNegotiable', 'yesNo'],
  ['Price includes', 'priceIncludes', 'list'],
  ['Parking charges', 'parkingCharges', 'enum'],
  ['Covered parking', 'coveredParking', 'count'],
  ['Open parking', 'openParking', 'count'],
  ['Brokerage', 'brokerageBp', 'percent'],
  ['Club membership charge', 'membershipChargePaise', 'paise'],
  ['Expected rental', 'expectedRentalPaise', 'paise'],
  ['Expected return a year', 'expectedRoiBp', 'percent'],
  ['Under a loan', 'isUnderLoan', 'yesNo'],
  ['Similar units available', 'hasSimilarUnits', 'yesNo'],
  ['All-inclusive price', 'isAllInclusivePrice', 'yesNo'],
  ['Tax excluded', 'isTaxExcluded', 'yesNo'],
  ['Open to other agents', 'shareWithAgents', 'yesNo'],
];

/** "Double sharing: ₹6,500 a month, deposit ₹10,000" for each room type of a PG. */
function pgRooms(details: Details): ListingFact[] {
  return (details.pgRoomOptions ?? []).map((room) => ({
    label: `${room.sharing}-sharing room`,
    value: [
      `${formatINR(room.rentPaise)} a month`,
      room.depositPaise ? `deposit ${formatINR(room.depositPaise)}` : null,
      room.bedsAvailable != null ? `${room.bedsAvailable} beds free` : null,
      room.hasAc ? 'AC' : null,
      room.hasAttachedBath ? 'attached bath' : null,
    ]
      .filter(Boolean)
      .join(', '),
  }));
}

/** A queue entry, or a reported listing, which carries the public details alone. */
export type ReviewItem = Pick<ModerationQueueItem, 'details'> & Partial<ModerationQueueItem>;

/** What staff may see and the public may not. */
function privateRows(item: ReviewItem): ListingFact[] {
  const rows: Array<[string, string | undefined | null]> = [
    ['Second contact number', item.secondaryPhone],
    ['Shown by', item.shownBy ? humanise(item.shownBy) : null],
    ['Exclusive to us', item.isExclusive === undefined ? null : item.isExclusive ? 'Yes' : 'No'],
    ['Flat, house or shop number', item.unitNumber],
    ['Written address', item.exactAddress],
    [
      'Pin on the map',
      item.latitude != null && item.longitude != null ? `${item.latitude}, ${item.longitude}` : null,
    ],
  ];
  return rows.flatMap(([label, value]) => (value ? [{ label, value }] : []));
}

/**
 * Everything the post form collects, grouped, for the moderator. A group with
 * nothing in it is left out, so each kind of listing shows only what it asks.
 * The private group comes last and is the only one that is not public.
 */
export function reviewFactGroups(item: ReviewItem): FactGroup[] {
  const details = item.details;
  const groups: FactGroup[] = [
    { title: 'Key facts', rows: [...listingFacts(details), ...rowsOf(details, PLACE)] },
    { title: 'Rooms and finish', rows: rowsOf(details, HOME) },
    { title: 'Commercial', rows: rowsOf(details, COMMERCIAL) },
    { title: 'Plot and land', rows: rowsOf(details, PLOT) },
    { title: 'PG', rows: [...rowsOf(details, PG), ...pgRooms(details)] },
    { title: 'Flatmates', rows: rowsOf(details, FLATMATE) },
    { title: 'Rent terms', rows: rowsOf(details, RENT_TERMS) },
    { title: 'Price and extras', rows: rowsOf(details, PRICE) },
    { title: 'Staff only', rows: privateRows(item) },
  ];
  return groups.filter((group) => group.rows.length > 0);
}
