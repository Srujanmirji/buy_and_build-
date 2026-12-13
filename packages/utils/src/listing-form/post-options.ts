import type { SubmitListingRequest } from '@buybuild/contracts/types';

/**
 * The choices of the home-details and price-and-terms questions (onboarding
 * PR 3), as the API names them. The form shows these labels and keeps only
 * these values when a saved draft is read back.
 */
type Option<T extends string> = { value: T; label: string };
type Req = SubmitListingRequest;

export type KitchenType = NonNullable<Req['kitchenType']>;
export type Flooring = NonNullable<Req['flooring']>[number];
export type CurrentCondition = NonNullable<Req['currentCondition']>;
export type PriceDisplay = NonNullable<Req['priceDisplay']>;
export type PriceInclude = NonNullable<Req['priceIncludes']>[number];
export type MaintenancePeriod = NonNullable<Req['maintenancePeriod']>;
export type ParkingCharges = NonNullable<Req['parkingCharges']>;
export type PaintingCharges = NonNullable<Req['paintingCharges']>;
export type Utility = NonNullable<Req['utilitiesIncluded']>[number];
export type RentOffer = NonNullable<Req['rentOffers']>[number];
export type RentMode = NonNullable<Req['rentMode']>;
export type OpenSides = '1' | '2' | '3' | '4';

export const KITCHEN_OPTIONS: ReadonlyArray<Option<KitchenType>> = [
  { value: 'modular', label: 'Modular' },
  { value: 'semi_modular', label: 'Semi-modular' },
  { value: 'regular', label: 'Regular' },
];

export const FLOORING_OPTIONS: ReadonlyArray<Option<Flooring>> = [
  { value: 'vitrified_tiles', label: 'Vitrified tiles' },
  { value: 'ceramic_tiles', label: 'Ceramic tiles' },
  { value: 'mosaic', label: 'Mosaic' },
  { value: 'marble', label: 'Marble' },
  { value: 'italian_marble', label: 'Italian marble' },
  { value: 'granite', label: 'Granite' },
  { value: 'wooden', label: 'Wooden' },
  { value: 'cement', label: 'Cement' },
  { value: 'concrete', label: 'Concrete' },
  { value: 'polished_concrete', label: 'Polished concrete' },
  { value: 'other', label: 'Other' },
];

export const OPEN_SIDES_OPTIONS: ReadonlyArray<Option<OpenSides>> = [
  { value: '1', label: '1' },
  { value: '2', label: '2' },
  { value: '3', label: '3' },
  { value: '4', label: '4 (corner)' },
];

export const CONDITION_OPTIONS: ReadonlyArray<Option<CurrentCondition>> = [
  { value: 'vacant', label: 'Vacant' },
  { value: 'rented', label: 'Rented out' },
  { value: 'own_business', label: 'Own business runs here' },
  { value: 'new', label: 'New, never lived in' },
];

export const PRICE_DISPLAY_OPTIONS: ReadonlyArray<Option<PriceDisplay>> = [
  { value: 'fixed', label: 'Fixed' },
  { value: 'negotiable', label: 'Negotiable' },
  { value: 'onwards', label: 'Onwards (starting price)' },
  { value: 'call_for_price', label: 'On request' },
];

export const PRICE_INCLUDES_OPTIONS: ReadonlyArray<Option<PriceInclude>> = [
  { value: 'plc', label: 'Preferred location charge' },
  { value: 'car_parking', label: 'Car parking' },
  { value: 'club_membership', label: 'Club membership' },
];

export const MAINTENANCE_PERIOD_OPTIONS: ReadonlyArray<Option<MaintenancePeriod>> = [
  { value: 'monthly', label: 'Monthly' },
  { value: 'quarterly', label: 'Quarterly' },
  { value: 'half_yearly', label: 'Half-yearly' },
  { value: 'yearly', label: 'Yearly' },
  { value: 'one_time', label: 'One time' },
];

export const PARKING_CHARGES_OPTIONS: ReadonlyArray<Option<ParkingCharges>> = [
  { value: 'included', label: 'Included in the rent' },
  { value: 'separate', label: 'Charged separately' },
];

export const PAINTING_CHARGES_OPTIONS: ReadonlyArray<Option<PaintingCharges>> = [
  { value: 'none', label: 'None' },
  { value: 'as_per_cost', label: 'As per actual cost' },
  { value: 'one_month', label: 'One month of rent' },
  { value: 'custom', label: 'To be agreed' },
];

export const UTILITY_OPTIONS: ReadonlyArray<Option<Utility>> = [
  { value: 'electricity', label: 'Electricity' },
  { value: 'water', label: 'Water' },
];

export const RENT_OFFER_OPTIONS: ReadonlyArray<Option<RentOffer>> = [
  { value: 'free_rental_agreement', label: 'Rental agreement free' },
  { value: 'free_police_verification', label: 'Police verification free' },
  { value: 'zero_brokerage', label: 'No brokerage' },
  { value: 'fifteen_days_rent_off', label: '15 days of rent off' },
  { value: 'one_month_rent_off', label: 'One month of rent off' },
  { value: 'one_month_deposit', label: 'Deposit of one month only' },
  { value: 'deposit_10_percent_off', label: '10% off the deposit' },
  { value: 'deposit_30_percent_off', label: '30% off the deposit' },
  { value: 'free_deep_cleaning', label: 'Deep cleaning free' },
  { value: 'free_painting', label: 'Painting free' },
];

export const RENT_MODE_OPTIONS: ReadonlyArray<Option<RentMode>> = [
  { value: 'rent', label: 'Rent' },
  { value: 'lease', label: 'Lease' },
];

/** Deposit chips: months of rent. 0 clears the deposit. */
export const DEPOSIT_MONTHS = [0, 1, 2, 6] as const;

/** A value kept only when it is one of the options; '' otherwise. */
export function oneOf<T extends string>(options: ReadonlyArray<Option<T>>, value: unknown): T | '' {
  return options.find((option) => option.value === value)?.value ?? '';
}

/** Only the values that are options, each once. */
export function someOf<T extends string>(options: ReadonlyArray<Option<T>>, values: unknown): T[] {
  if (!Array.isArray(values)) return [];
  return options.filter((option) => values.includes(option.value)).map((option) => option.value);
}
