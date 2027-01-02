import {
  MAX_RENT_PAISE,
  MAX_SALE_PRICE_PAISE,
  RENT_TOO_HIGH,
  SALE_PRICE_TOO_HIGH,
} from '@buybuild/contracts/listing-rules';
import { parseRupeesToPaise } from '@buybuild/utils/formatters';
import type { ListingFields } from './listing-request.ts';
import { AREA_UNITS } from './land-units.ts';
import {
  CONDITION_OPTIONS,
  DEPOSIT_MONTHS,
  FLOORING_OPTIONS,
  KITCHEN_OPTIONS,
  MAINTENANCE_PERIOD_OPTIONS,
  OPEN_SIDES_OPTIONS,
  PAINTING_CHARGES_OPTIONS,
  PARKING_CHARGES_OPTIONS,
  PRICE_DISPLAY_OPTIONS,
  PRICE_INCLUDES_OPTIONS,
  RENT_MODE_OPTIONS,
  RENT_OFFER_OPTIONS,
  UTILITY_OPTIONS,
  oneOf,
  someOf,
  type CurrentCondition,
} from './post-options.ts';
import type { OwnerListingDraft } from './post-property.ts';

/**
 * The home-details and price-and-terms answers (onboarding PR 3) as the API
 * takes them. Each is sent only where the server accepts it: sale terms on a
 * sale, rent terms on a rental, brokerage from an agent or builder, "no
 * brokers" from an owner. A PG's price is its rooms', so from this step it
 * sends only the brokers answer; its charges are in post-living.ts.
 */
type Errors = Partial<Record<keyof OwnerListingDraft, string>>;

export const MONEY_ERROR = 'Enter an amount in rupees, or leave it empty.';
const FEET_PER_METRE = 3.28084;
const MAX_BEDROOM_ROWS = 20;

export const money = (text: string) => (text.trim() === '' ? undefined : (parseRupeesToPaise(text) ?? undefined));
const isBuilt = (draft: Pick<OwnerListingDraft, 'category'>) =>
  draft.category === 'residential' || draft.category === 'commercial';

/** A whole number from `min` (0 unless said) to `max`, or nothing. */
export function upTo(text: string, max: number, min = 0): number | undefined {
  const value = Number(text.trim());
  return text.trim() !== '' && Number.isInteger(value) && value >= min && value <= max ? value : undefined;
}

/** How many "Bedroom N" size rows a bedroom count shows: none for a 1 RK, five for 5+. */
export function bedroomRows(bedrooms: string): number {
  const count = Number(bedrooms);
  return bedrooms === '' || !Number.isInteger(count) ? 0 : Math.min(count, MAX_BEDROOM_ROWS);
}

/** The road in front, in whole feet 1–1000; metres are converted. Undefined when blank or out of range. */
export function roadWidthFt(draft: Pick<OwnerListingDraft, 'roadWidth' | 'roadWidthUnit'>): number | undefined {
  const value = Number(draft.roadWidth.replace(/,/g, '').trim());
  if (draft.roadWidth.trim() === '' || !Number.isFinite(value) || value <= 0) return undefined;
  const feet = Math.round(draft.roadWidthUnit === 'm' ? value * FEET_PER_METRE : value);
  return feet >= 1 && feet <= 1000 ? feet : undefined;
}

/** "1.5" (percent) → 150 basis points. Undefined when blank, null when it is not 0–10% with two decimals at most. */
export function brokerageBp(text: string): number | undefined | null {
  const typed = text.trim();
  if (typed === '') return undefined;
  if (!/^\d{1,2}(\.\d{1,2})?$/.test(typed)) return null;
  const bp = Math.round(Number(typed) * 100);
  return bp <= 1000 ? bp : null;
}

/** The sq ft in one bigha the poster gave, or undefined. */
export function bighaSqftOf(draft: Pick<OwnerListingDraft, 'bighaSqft'>): number | undefined {
  const value = Number(draft.bighaSqft.replace(/,/g, '').trim());
  return draft.bighaSqft.trim() !== '' && Number.isFinite(value) && value > 0 ? value : undefined;
}

/**
 * Vacant, rented and so on: asked of a home or commercial place for rent, or
 * for sale once new or resale is said. Only a new property can be "new", and
 * only a commercial one has its owner's business in it.
 */
export function conditionOptions(
  draft: Pick<OwnerListingDraft, 'purpose' | 'category' | 'transactionType'>,
): ReadonlyArray<{ value: CurrentCondition; label: string }> {
  if (!isBuilt(draft) || (draft.purpose === 'sale' && draft.transactionType === '')) return [];
  return CONDITION_OPTIONS.filter(
    (option) =>
      option.value === 'vacant' ||
      option.value === 'rented' ||
      (option.value === 'own_business' && draft.category === 'commercial') ||
      (option.value === 'new' && draft.purpose === 'sale' && draft.transactionType === 'new'),
  );
}

/** The deposit text a "n months" chip fills in: n months of rent, in rupees. "None" is 0, not blank, so it stays chosen. */
export function depositFor(rentPaise: number, months: number): string {
  return String((rentPaise * months) / 100);
}

/** "0" (or "0.00"): no deposit, which a blank, unanswered deposit is not. */
export function isZeroRupees(text: string): boolean {
  const cleaned = text.replace(/[,\s₹]/g, '');
  return /^\d+(\.\d{1,2})?$/.test(cleaned) && Number(cleaned) === 0;
}

/** Which chip a typed deposit matches, as text; '' when none does. */
export function depositMonthsOf(rentText: string, depositText: string): string {
  const rent = parseRupeesToPaise(rentText);
  if (isZeroRupees(depositText)) return '0';
  const deposit = parseRupeesToPaise(depositText);
  if (rent === null || deposit === null) return '';
  return String(DEPOSIT_MONTHS.find((months) => months > 0 && rent * months === deposit) ?? '');
}

/** Land is sold by the sq yd: choosing plot / land starts there, unless an area is already typed in another unit. */
export function unitForCategory(
  draft: Pick<OwnerListingDraft, 'areaUnit' | 'area'>,
  category: OwnerListingDraft['category'],
): Partial<OwnerListingDraft> {
  return category === 'plot' && draft.areaUnit === 'sqft' && draft.area.trim() === '' ? { areaUnit: 'sqyd' } : {};
}

/** Rooms, floors and surroundings, from the details step. */
export function profileFields(draft: OwnerListingDraft): Partial<ListingFields> {
  const isHome = draft.category === 'residential';
  const built = isBuilt(draft);
  const hasCar = asksCarSpaces(draft);
  // A row with one side, or a blank one, is not a size.
  const sizes = draft.bedroomSizes.slice(0, bedroomRows(draft.bedrooms)).flatMap((row) => {
    const lengthFt = Number(row.length);
    const breadthFt = Number(row.breadth);
    const fits = (feet: number) => Number.isInteger(feet) && feet >= 1 && feet <= 200;
    return row.length !== '' && row.breadth !== '' && fits(lengthFt) && fits(breadthFt) ? [{ lengthFt, breadthFt }] : [];
  });
  const condition = conditionOptions(draft).find((option) => option.value === draft.currentCondition)?.value;

  return {
    bedroomSizes: isHome && sizes.length ? sizes : undefined,
    kitchenType: isHome ? draft.kitchenType || undefined : undefined,
    // An empty list is sent, not left out, so an autosave can clear what an earlier one stored.
    flooring: built ? draft.flooring : undefined,
    coveredParking: built && hasCar ? upTo(draft.coveredParking, 50) : undefined,
    openParking: built && hasCar ? upTo(draft.openParking, 50) : undefined,
    openSides: isHome && draft.openSides ? Number(draft.openSides) : undefined,
    roadWidthFt: built ? roadWidthFt(draft) : undefined,
    currentCondition: condition,
    isUnderLoan: draft.purpose === 'sale' && draft.isUnderLoan !== '' ? draft.isUnderLoan === 'yes' : undefined,
    hasSimilarUnits: draft.propertyType !== 'pg' ? draft.hasSimilarUnits : undefined,
  };
}

/** Parking charges mean nothing once the details step said there is no parking. Unanswered still asks. */
export function hasParking(draft: Pick<OwnerListingDraft, 'parking'>): boolean {
  return draft.parking !== 'none';
}

/** "Car parking" in the price means nothing without a car space. Unanswered still asks. */
export function hasCarParking(draft: Pick<OwnerListingDraft, 'parking'>): boolean {
  return draft.parking !== 'none' && draft.parking !== 'two_wheeler';
}

/** Covered and open car spaces are asked only once a car space is chosen. Unanswered does not ask. */
export function asksCarSpaces(draft: Pick<OwnerListingDraft, 'parking'>): boolean {
  return draft.parking === 'four_wheeler' || draft.parking === 'both';
}

/** A sale whose price already includes club membership is not asked its charge again. */
export function asksMembership(draft: Pick<OwnerListingDraft, 'purpose' | 'priceIncludes'>): boolean {
  return !(draft.purpose === 'sale' && draft.priceIncludes.includes('club_membership'));
}

/** Price and terms, from their own step. `relationship` is what the listing is sent with. */
export function pricingFields(draft: OwnerListingDraft, relationship: ListingFields['relationship']): Partial<ListingFields> {
  const brokers = {
    brokerageBp: relationship === 'owner' ? undefined : (brokerageBp(draft.brokerage) ?? undefined),
    noBrokerResponses: relationship === 'owner' ? draft.noBrokerResponses : undefined,
  };
  if (draft.propertyType === 'pg') return brokers;
  const isSale = draft.purpose === 'sale';
  const isRent = !isSale;

  return {
    // For a sale "Negotiable" is one way of showing the price; a rental keeps its checkbox.
    priceDisplay: isSale ? draft.priceDisplay || undefined : undefined,
    // An explicit false, so switching from "Negotiable" to another display clears it on a saved draft.
    isPriceNegotiable: isSale ? (draft.priceDisplay ? draft.priceDisplay === 'negotiable' : undefined) : draft.isNegotiable || undefined,
    isAllInclusivePrice: draft.isAllInclusive || undefined,
    isTaxExcluded: draft.isTaxExcluded || undefined,
    bookingAmountPaise: isSale ? money(draft.bookingAmount) : undefined,
    annualDuesPaise: isSale ? money(draft.annualDues) : undefined,
    priceIncludes: isSale
      ? draft.priceIncludes.filter((value) => value !== 'car_parking' || hasCarParking(draft))
      : undefined,
    expectedRentalPaise: isSale ? money(draft.expectedRental) : undefined,
    membershipChargePaise: asksMembership(draft) ? money(draft.membershipCharge) : undefined,
    parkingCharges: isRent && hasParking(draft) ? draft.parkingCharges || undefined : undefined,
    paintingCharges: isRent ? draft.paintingCharges || undefined : undefined,
    utilitiesIncluded: isRent ? draft.utilitiesIncluded : undefined,
    rentOffers: isRent
      ? draft.rentOffers.filter((offer) => offer !== 'zero_brokerage' || relationship !== 'owner')
      : undefined,
    rentMode: isRent && draft.category === 'residential' ? draft.rentMode || undefined : undefined,
    ...brokers,
  };
}

/** What is wrong on the price-and-terms step. A PG's own charges are checked in post-living.ts. */
export function pricingErrors(draft: OwnerListingDraft): Errors {
  const errors: Errors = {};
  if (draft.propertyType === 'pg') return brokerageErrors(draft, false);
  const price = parseRupeesToPaise(draft.price);
  if (price === null) {
    errors.price = draft.purpose === 'rent' ? 'Enter the monthly rent.' : 'Enter the asking price.';
  } else if (draft.purpose === 'rent' && price > MAX_RENT_PAISE) {
    errors.price = RENT_TOO_HIGH;
  } else if (draft.purpose === 'sale' && price > MAX_SALE_PRICE_PAISE) {
    errors.price = SALE_PRICE_TOO_HIGH;
  }
  for (const field of ['deposit', 'maintenance', 'bookingAmount', 'annualDues', 'expectedRental', 'membershipCharge'] as const) {
    if (field === 'deposit' && isZeroRupees(draft.deposit)) continue;
    if (draft[field].trim() !== '' && parseRupeesToPaise(draft[field]) === null) errors[field] = MONEY_ERROR;
  }
  return { ...errors, ...brokerageErrors(draft, draft.purpose === 'rent') };
}

/** An agent's or builder's brokerage; `asksOffers` when the step also offers "No brokerage". */
function brokerageErrors(draft: OwnerListingDraft, asksOffers: boolean): Errors {
  if (draft.role !== 'agent' && draft.role !== 'builder') return {};
  const bp = brokerageBp(draft.brokerage);
  if (bp === null) return { brokerage: 'Enter the brokerage as a percent from 0 to 10, e.g. 1.5.' };
  if (asksOffers && draft.rentOffers.includes('zero_brokerage') && (bp ?? 0) > 0) {
    return { brokerage: 'You offer no brokerage: leave this empty or untick "No brokerage".' };
  }
  return {};
}

/** The new answers of a saved draft, keeping only values this form offers. */
export function restoreTerms(saved: Record<string, unknown>, restored: OwnerListingDraft): Partial<OwnerListingDraft> {
  const side = (value: unknown) => (typeof value === 'string' ? value.replace(/\D/g, '').slice(0, 3) : '');
  const yesNo = (value: unknown) => (value === 'yes' || value === 'no' ? value : '');
  const priceDisplay = oneOf(PRICE_DISPLAY_OPTIONS, saved.priceDisplay);
  return {
    areaUnit: oneOf(AREA_UNITS, saved.areaUnit) || 'sqft',
    bedroomSizes: Array.isArray(saved.bedroomSizes)
      ? saved.bedroomSizes.slice(0, MAX_BEDROOM_ROWS).map((row: unknown) => {
          const pair = (row !== null && typeof row === 'object' ? row : {}) as Record<string, unknown>;
          return { length: side(pair.length), breadth: side(pair.breadth) };
        })
      : [],
    kitchenType: oneOf(KITCHEN_OPTIONS, saved.kitchenType),
    flooring: someOf(FLOORING_OPTIONS, saved.flooring),
    openSides: oneOf(OPEN_SIDES_OPTIONS, saved.openSides),
    roadWidthUnit: saved.roadWidthUnit === 'm' ? 'm' : 'ft',
    currentCondition: oneOf(CONDITION_OPTIONS, saved.currentCondition),
    isUnderLoan: yesNo(saved.isUnderLoan),
    // A sale saved before "Show the price as" existed said negotiable with a tick.
    priceDisplay: priceDisplay || (restored.purpose === 'sale' && restored.isNegotiable ? 'negotiable' : ''),
    priceIncludes: someOf(PRICE_INCLUDES_OPTIONS, saved.priceIncludes),
    maintenancePeriod: oneOf(MAINTENANCE_PERIOD_OPTIONS, saved.maintenancePeriod),
    parkingCharges: oneOf(PARKING_CHARGES_OPTIONS, saved.parkingCharges),
    paintingCharges: oneOf(PAINTING_CHARGES_OPTIONS, saved.paintingCharges),
    utilitiesIncluded: someOf(UTILITY_OPTIONS, saved.utilitiesIncluded),
    rentOffers: someOf(RENT_OFFER_OPTIONS, saved.rentOffers),
    rentMode: oneOf(RENT_MODE_OPTIONS, saved.rentMode),
  };
}
