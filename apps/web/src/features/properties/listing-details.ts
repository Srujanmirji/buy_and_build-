import type { PublicListing } from '@buybuild/contracts/types';
import { formatINR, listedAreaSqft } from '@buybuild/utils/formatters';
import { COMMERCIAL_TYPES } from '@buybuild/utils/listing-form/listing-request';
import { LAND_TYPES } from '@buybuild/utils/listing-form/listing-strength';
import {
  BUILDING_TYPE_OPTIONS,
  CONSTRUCTION_OPTIONS,
  ELECTRICITY_OPTIONS,
  HUB_OPTIONS,
  LOCATED_NEAR_OPTIONS,
  PANTRY_OPTIONS,
  SEWAGE_OPTIONS,
  ZONE_OPTIONS,
} from '@buybuild/utils/listing-form/post-branches';
import {
  FLATMATE_FEATURE_OPTIONS,
  FLATMATE_ROOM_OPTIONS,
  ALSO_ALLOWED_OPTIONS,
  COMMON_AREA_OPTIONS,
  FOOD_CHARGE_OPTIONS,
  MANAGED_BY_OPTIONS,
  PG_RENT_INCLUDES_OPTIONS,
  PG_SERVICE_OPTIONS,
  WEEKEND_MEAL_OPTIONS,
} from '@buybuild/utils/listing-form/post-living';
import {
  MAINTENANCE_PERIOD_OPTIONS,
  PAINTING_CHARGES_OPTIONS,
  PARKING_CHARGES_OPTIONS,
  PRICE_DISPLAY_OPTIONS,
  PRICE_INCLUDES_OPTIONS,
  RENT_OFFER_OPTIONS,
  UTILITY_OPTIONS,
} from '@buybuild/utils/listing-form/post-options';
import { OCCUPANCY_OPTIONS } from '@buybuild/utils/listing-form/post-property';
import { areaText } from './listing-area';
import {
  POSSESSION,
  ageLabel,
  labelsOf,
  optionLabel,
  type ListingFact,
} from './listing-facts';

/** A titled run of facts on the listing page; the page leaves out one with none. */
export interface FactGroup {
  id: string;
  title: string;
  facts: ListingFact[];
}

const yesNo = (value: boolean | null | undefined): string | null => (value == null ? null : value ? 'Yes' : 'No');
const rupees = (paise: number | null | undefined): string | null => (paise ? formatINR(paise) : null);
const feet = (value: number | null | undefined): string | null => (value ? `${value} ft` : null);
const count = (value: number | null | undefined): string | null => (value ? `${value}` : null);
/** Basis points as a percentage: 850 → "8.5%". */
const percent = (bp: number | null | undefined): string | null => (bp ? `${bp / 100}%` : null);
const years = (value: number | null | undefined): string | null =>
  value == null ? null : value === 1 ? '1 year' : `${value} years`;
const list = (values: readonly string[] | null | undefined): string | null => (values?.length ? values.join(', ') : null);

/** Keeps the facts we were given, in order; nothing blank, "null" or "undefined" gets through. */
function given(candidates: Array<[string, string | null | undefined]>): ListingFact[] {
  return candidates
    .filter((candidate): candidate is [string, string] => Boolean(candidate[1]?.trim()))
    .map(([label, value]) => ({ label, value }));
}

/** Money, rent or sale: how the figure is read and what else is charged. */
function priceFacts(listing: PublicListing): ListingFact[] {
  const isRent = listing.purpose === 'rent';
  const stated = `(as stated by the ${listing.listedBy ?? 'poster'})`;
  return given([
    ['Price shown as', optionLabel(PRICE_DISPLAY_OPTIONS, listing.priceDisplay)],
    ['Maintenance billed', listing.maintenancePaise ? optionLabel(MAINTENANCE_PERIOD_OPTIONS, listing.maintenancePeriod) : null],
    ['Parking charges', optionLabel(PARKING_CHARGES_OPTIONS, listing.parkingCharges)],
    ['Painting charges', optionLabel(PAINTING_CHARGES_OPTIONS, listing.paintingCharges)],
    ['Club membership charge', rupees(listing.membershipChargePaise)],
    ['Price includes', labelsOf(PRICE_INCLUDES_OPTIONS, listing.priceIncludes)],
    ['Utilities included', labelsOf(UTILITY_OPTIONS, listing.utilitiesIncluded)],
    ['Deposit negotiable', isRent ? yesNo(listing.isDepositNegotiable) : null],
    ['Offers', labelsOf(RENT_OFFER_OPTIONS, listing.rentOffers)],
    ['Expected rental', listing.purpose === 'sale' && listing.expectedRentalPaise ? `${formatINR(listing.expectedRentalPaise)} a month` : null],
    ['Under a loan', listing.isUnderLoan == null ? null : `${yesNo(listing.isUnderLoan)} ${stated}`],
    ['Similar units available', yesNo(listing.hasSimilarUnits)],
  ]);
}

function commercialFacts(listing: PublicListing): ListingFact[] {
  const seats =
    listing.seatsMin && listing.seatsMax && listing.seatsMin !== listing.seatsMax
      ? `${listing.seatsMin} to ${listing.seatsMax}`
      : count(listing.seatsMax ?? listing.seatsMin);
  return given([
    ['Building type', optionLabel(BUILDING_TYPE_OPTIONS, listing.buildingType)],
    ['Location hub', optionLabel(HUB_OPTIONS, listing.locationHub)],
    ['Near', labelsOf(LOCATED_NEAR_OPTIONS, listing.locatedNear)],
    ['Pantry', optionLabel(PANTRY_OPTIONS, listing.pantry)],
    ['Seats', seats],
    ['Cabins', count(listing.cabins)],
    ['Meeting rooms', count(listing.meetingRooms)],
    ['Passenger lifts', count(listing.passengerLifts)],
    ['Service lifts', count(listing.serviceLifts)],
    ['Staircases', count(listing.staircases)],
    ['Private washrooms', count(listing.privateWashrooms)],
    ['Shared washrooms', count(listing.sharedWashrooms)],
    ['Entrance width', feet(listing.entranceWidthFt)],
    ['Ceiling height', feet(listing.ceilingHeightFt)],
    ['Corner property', yesNo(listing.isCornerProperty)],
    ['On a main road', yesNo(listing.isMainRoadFacing)],
    ['Fire NOC', yesNo(listing.hasFireNoc)],
    ['Occupancy certificate', yesNo(listing.hasOccupancyCertificate)],
    ['DG / UPS included', yesNo(listing.isDgUpsIncluded)],
    ['Manager on site', yesNo(listing.isManagerOnSite)],
    ['Tenant may change interiors', yesNo(listing.willModifyInteriors)],
    ['Pre-leased', yesNo(listing.isPreLeased)],
    ['Lease term', years(listing.leaseDurationYears)],
    ['Lease remaining', years(listing.leaseYearsRemaining)],
    ['Current rent', listing.currentLeaseRentPaise ? `${formatINR(listing.currentLeaseRentPaise)} a month` : null],
    ['Expected return', percent(listing.expectedRoiBp)],
    ['Rent increase', listing.rentEscalationBp ? `${percent(listing.rentEscalationBp)} a year` : null],
    ['Ideal for', list(listing.idealFor)],
    ['Current business', list(listing.currentBusiness)],
  ]);
}

function plotFacts(listing: PublicListing): ListingFact[] {
  const size = listing.plotLengthFt && listing.plotBreadthFt ? `${listing.plotLengthFt} × ${listing.plotBreadthFt} ft` : null;
  return given([
    ['Plot size', size],
    ['Road width', feet(listing.roadWidthFt)],
    ['Open sides', count(listing.openSides)],
    ['Floors allowed', count(listing.floorsAllowed)],
    ['Zone', optionLabel(ZONE_OPTIONS, listing.zoneType)],
    ['Corner plot', yesNo(listing.isCornerProperty)],
    ['On a main road', yesNo(listing.isMainRoadFacing)],
    ['Electricity', optionLabel(ELECTRICITY_OPTIONS, listing.electricityConnection)],
    ['Sewage', optionLabel(SEWAGE_OPTIONS, listing.sewage)],
    ['Already built on it', labelsOf(CONSTRUCTION_OPTIONS, listing.constructionTypes)],
  ]);
}

function pgFacts(listing: PublicListing): ListingFact[] {
  const food = optionLabel(FOOD_CHARGE_OPTIONS, listing.foodCharges);
  const foodAmount = rupees(listing.foodChargePaise);
  return given([
    ['Managed by', optionLabel(MANAGED_BY_OPTIONS, listing.pgManagedBy)],
    ['Total beds', count(listing.pgTotalBeds)],
    ['Food charges', food && foodAmount ? `${food}, ${foodAmount}` : food],
    ['Weekend meals', labelsOf(WEEKEND_MEAL_OPTIONS, listing.weekendMeals)],
    ['Rent includes', labelsOf(PG_RENT_INCLUDES_OPTIONS, listing.pgRentIncludes)],
    ['Common areas', labelsOf(COMMON_AREA_OPTIONS, listing.commonAreas)],
    ['Services', labelsOf(PG_SERVICE_OPTIONS, listing.pgServices)],
    ['Also allowed', labelsOf(ALSO_ALLOWED_OPTIONS, listing.allowedInHouse)],
    ['Move-in charge', rupees(listing.moveInChargePaise)],
    ['Electricity charge', rupees(listing.electricityChargePaise)],
  ]);
}

function flatmateFacts(listing: PublicListing): ListingFact[] {
  return given([
    ['Sharing', optionLabel(OCCUPANCY_OPTIONS, listing.occupancy)],
    ['Room type', optionLabel(FLATMATE_ROOM_OPTIONS, listing.flatmateRoomType)],
    ['Room has', labelsOf(FLATMATE_FEATURE_OPTIONS, listing.flatmateRoomFeatures)],
  ]);
}

/**
 * The detail page's sections beyond the overview, per kind of property. Fields
 * the post form asks only of another kind are ignored, so a home changed to an
 * office does not show its old answers. Directions, tower, unit number and
 * brokerage are not here: whether they are public is the client's call.
 */
export function listingGroups(listing: PublicListing): FactGroup[] {
  const isPg = listing.propertyType === 'pg';
  const groups: FactGroup[] = [
    { id: 'price-details', title: 'Price details', facts: priceFacts(listing) },
    {
      id: 'commercial',
      title: 'Commercial details',
      facts: COMMERCIAL_TYPES.has(listing.propertyType) ? commercialFacts(listing) : [],
    },
    { id: 'plot', title: 'Plot details', facts: LAND_TYPES.has(listing.propertyType) ? plotFacts(listing) : [] },
    { id: 'pg', title: 'PG details', facts: isPg ? pgFacts(listing) : [] },
    {
      id: 'flatmate',
      title: 'Room and flatmates',
      facts: !isPg && listing.occupancy && listing.occupancy !== 'whole' ? flatmateFacts(listing) : [],
    },
  ];
  return groups.filter((group) => group.facts.length > 0);
}

/** The place, project and landmark a poster named; the street address is not public. */
export function localityFacts(listing: PublicListing): ListingFact[] {
  return given([
    ['Project', listing.projectName],
    ['Area', listing.subLocality],
    ['Landmark', listing.landmark],
  ]);
}

/** The headline area, as a card or the compare table shows it, in the unit the poster used: a plot's by plot area, a building's by built-up. */
export function headlineArea(listing: PublicListing, isCompact = false): string | null {
  const sqft = LAND_TYPES.has(listing.propertyType) ? listing.plotAreaSqft : listedAreaSqft(listing);
  return sqft ? areaText(sqft, listing, isCompact) : null;
}

const MAX_CARD_BADGES = 4;

/**
 * What a buyer scans for before opening a listing: new or resale, possession, RERA, age.
 * RERA comes before age so the cap never drops it. As on the page, answers the form asks
 * only of another kind (a plot's age, a PG's possession) are ignored. A bare RERA number is
 * not an approval, so the chip says "RERA no." unless the poster states the layout is approved.
 */
export function cardBadges(listing: PublicListing): string[] {
  const isLand = LAND_TYPES.has(listing.propertyType);
  const isPg = listing.propertyType === 'pg';
  const age = isLand || isPg ? null : ageLabel(listing.propertyAgeYears);
  const badges = [
    listing.transactionType === 'new' ? 'New' : listing.transactionType === 'resale' ? 'Resale' : null,
    !isPg && listing.possessionStatus ? POSSESSION[listing.possessionStatus] : null,
    listing.reraNumber ? (listing.reraApproved === true ? 'RERA approved' : 'RERA no.') : null,
    age ? (listing.propertyAgeYears === 0 ? age : `${age} old`) : null,
  ];
  return badges.filter((badge): badge is string => badge !== null).slice(0, MAX_CARD_BADGES);
}
