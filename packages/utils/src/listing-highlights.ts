import type { PgRoomOption, PublicListing } from '@buybuild/contracts/types';
import { formatArea, formatINR, formatPropertyPrice } from './formatters.ts';
import { foodText, given, seatsText } from './listing-details.ts';
import { clockLabel, houseRules, labelsOf, mealsLabel, sharingLabel, type ListingFact } from './listing-facts.ts';
import { COMMERCIAL_TYPES } from './listing-form/listing-request.ts';
import { LAND_TYPES } from './listing-form/listing-strength.ts';
import { ALSO_ALLOWED_OPTIONS, PG_RENT_INCLUDES_OPTIONS, ROOM_FACILITY_OPTIONS } from './listing-form/post-living.ts';

/**
 * The parts of a PG, plot or office page that are drawn rather than listed, as
 * data. Only what the poster gave: an absent answer is left out, never zeroed.
 */

export interface PgRoomCard {
  key: string;
  /** Beds in the room; 4 means four or more. */
  sharing: number;
  title: string;
  /** A month, per bed. */
  rent: string;
  deposit: string | null;
  /** "Attached bathroom, AC" */
  details: string | null;
  /** "4 beds free" */
  bedsFree: string | null;
}

/** "Cupboard", "study table": later items start small, except "AC" and "TV". */
const midSentence = (word: string) => (/^[A-Z]{2}/.test(word) ? word : word.charAt(0).toLowerCase() + word.slice(1));

function roomDetails(room: PgRoomOption): string | null {
  const has = new Set<string>(room.facilities);
  const words = [
    room.hasAttachedBath || has.has('attached_bathroom') ? 'Attached bathroom' : null,
    room.hasAc || has.has('ac') ? 'AC' : null,
    ...ROOM_FACILITY_OPTIONS.filter((option) => has.has(option.value)).map((option) => option.label),
  ].filter((word): word is string => word !== null);
  return words.length ? words.map((word, i) => (i === 0 ? word : midSentence(word))).join(', ') : null;
}

function bedsFree(beds: number | null | undefined): string | null {
  if (beds == null) return null;
  if (beds === 0) return 'No beds free';
  return beds === 1 ? '1 bed free' : `${beds} beds free`;
}

/** A PG's kinds of room, cheapest first. */
export function pgRoomCards(listing: PublicListing): PgRoomCard[] {
  if (listing.propertyType !== 'pg') return [];
  return [...(listing.pgRoomOptions ?? [])]
    .sort((a, b) => a.rentPaise - b.rentPaise)
    .map((room, i) => ({
      key: `${room.sharing}-${i}`,
      sharing: room.sharing,
      title: sharingLabel(room.sharing),
      rent: formatPropertyPrice(room.rentPaise),
      deposit: room.depositPaise ? formatINR(room.depositPaise) : null,
      details: roomDetails(room),
      bedsFree: bedsFree(room.bedsAvailable),
    }));
}

/** What a PG's rent covers, and what is paid beside it. Null for anything but a PG. */
export function pgCharges(listing: PublicListing): { includes: string[]; rows: ListingFact[] } | null {
  if (listing.propertyType !== 'pg') return null;
  const meals = listing.meals ?? [];
  // Only when the poster said so: what meals cost is an optional answer.
  const isFoodInRent = meals.length > 0 && listing.foodCharges === 'included';
  const covered = new Set<string>(listing.pgRentIncludes);
  const rupees = (paise: number | null | undefined) => (paise ? formatINR(paise) : null);
  return {
    includes: [
      ...(isFoodInRent ? [mealsLabel(meals)] : []),
      ...PG_RENT_INCLUDES_OPTIONS.filter((option) => covered.has(option.value)).map((option) => option.label),
    ],
    rows: given([
      ['Deposit', rupees(listing.securityDepositPaise)],
      ['Meals', meals.length > 0 && !listing.foodCharges ? mealsLabel(meals) : null],
      ['Food charges', listing.foodCharges === 'included' ? null : foodText(listing)],
      ['Move-in charge', rupees(listing.moveInChargePaise)],
      ['Electricity charge', covered.has('electricity') ? null : rupees(listing.electricityChargePaise)],
    ]),
  };
}

/** A PG's house rules: the gate and overnight guests, then the rules every rental has. */
export function stayRules(listing: PublicListing): ListingFact[] {
  if (listing.purpose !== 'rent') return [];
  const guests = listing.guestsAllowed;
  return [
    ...given([
      ['Gate closes at', listing.gateClosesAt ? clockLabel(listing.gateClosesAt) : null],
      ['Overnight guests', guests == null ? null : guests ? 'Allowed' : 'Not allowed'],
    ]),
    ...houseRules(listing),
    ...given([['Also allowed', labelsOf(ALSO_ALLOWED_OPTIONS, listing.allowedInHouse)]]),
  ];
}

/** Square feet as a drawing's large figure, without the unit: "2,400". */
const squareFeet = (sqft: number) => formatArea(sqft).replace(' sq.ft', '');

export type PlotDrawing =
  | { kind: 'sized'; lengthFt: number; breadthFt: number; area: string; road: string | null }
  | { kind: 'area'; area: string; road: string | null };

/** What a plot's drawing can show: both sides, else its area alone, else nothing (use the photo). */
export function plotDrawing(listing: PublicListing): PlotDrawing | null {
  if (!LAND_TYPES.has(listing.propertyType)) return null;
  const { plotLengthFt: lengthFt, plotBreadthFt: breadthFt, plotAreaSqft, roadWidthFt } = listing;
  const road = roadWidthFt ? `${roadWidthFt} ft road` : null;
  if (lengthFt && breadthFt) {
    return { kind: 'sized', lengthFt, breadthFt, area: squareFeet(plotAreaSqft || lengthFt * breadthFt), road };
  }
  return plotAreaSqft ? { kind: 'area', area: squareFeet(plotAreaSqft), road } : null;
}

export interface OfficeSpace {
  /** "40 to 60" */
  seats: string | null;
  counts: { value: string; label: string }[];
}

/** A commercial space's seats and the things in it that are counted. Null when none were given. */
export function officeSpace(listing: PublicListing): OfficeSpace | null {
  if (!COMMERCIAL_TYPES.has(listing.propertyType)) return null;
  const counted: [number | null | undefined, string, string][] = [
    [listing.cabins, 'Cabin', 'Cabins'],
    [listing.meetingRooms, 'Meeting room', 'Meeting rooms'],
    [listing.serviceLifts, 'Service lift', 'Service lifts'],
    [listing.privateWashrooms, 'Private washroom', 'Private washrooms'],
    [listing.sharedWashrooms, 'Shared washroom', 'Shared washrooms'],
    [listing.passengerLifts, 'Passenger lift', 'Passenger lifts'],
    [listing.staircases, 'Staircase', 'Staircases'],
  ];
  const counts = counted.flatMap(([n, one, many]) => (n ? [{ value: String(n), label: n === 1 ? one : many }] : []));
  const seats = seatsText(listing);
  return seats || counts.length ? { seats, counts } : null;
}
