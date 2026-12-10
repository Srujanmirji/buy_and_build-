import type { SubmitListingRequest } from '@buybuild/contracts/types';
import { parseRupeesToPaise } from '@buybuild/utils/formatters';

type Relationship = SubmitListingRequest['relationship'];
type PropertyType = SubmitListingRequest['propertyType'];
type Furnishing = NonNullable<SubmitListingRequest['furnishing']>;
type Tenant = NonNullable<SubmitListingRequest['preferredTenants']>[number];

/** Everything the five steps collect, as typed; turned into a request only at the end. */
export interface PostDraft {
  /** No default: who may list a property is a legal question (the API requires it). */
  relationship: Relationship | '';
  purpose: SubmitListingRequest['purpose'];
  propertyType: PropertyType;
  city: string;
  locality: string;
  state: string;
  pincode: string;
  bedrooms: number | null;
  bathrooms: number | null;
  furnishing: Furnishing | '';
  area: string;
  price: string;
  deposit: string;
  title: string;
  description: string;
  amenities: string[];
  tenants: Tenant[];
  isNonVegAllowed: boolean;
  isPetsAllowed: boolean;
  referralCode: string;
}

export const EMPTY_DRAFT: PostDraft = {
  relationship: '',
  purpose: 'rent',
  propertyType: 'apartment',
  city: '',
  locality: '',
  state: '',
  pincode: '',
  bedrooms: null,
  bathrooms: null,
  furnishing: '',
  area: '',
  price: '',
  deposit: '',
  title: '',
  description: '',
  amenities: [],
  tenants: [],
  isNonVegAllowed: false,
  isPetsAllowed: false,
  referralCode: '',
};

/** The five steps' titles and leads, in the website's words (screen 8). */
export const POST_STEPS = [
  { title: 'What are you listing?', lead: 'Rent it out or sell it, and what kind of property it is.' },
  { title: 'Where is it?', lead: 'Buyers search by area. Your exact address is never shown.' },
  { title: 'Property profile', lead: 'The details buyers compare first.' },
  { title: 'Photos and a title', lead: 'Clear photos and a plain title get far more enquiries.' },
  { title: 'Amenities and rules', lead: 'What comes with it, and your terms.' },
] as const;

/**
 * The kinds of property this form can post. No PG: the API needs who a PG is
 * for and its room options, which this form does not collect, so a PG could
 * only fail on submit. The website posts PGs; PG browsing in the app is unchanged.
 */
export const POST_TYPES: readonly { id: PropertyType; label: string }[] = [
  { id: 'apartment', label: 'Flat' },
  { id: 'villa', label: 'House or villa' },
  { id: 'builder_floor', label: 'Builder floor' },
  { id: 'plot', label: 'Plot' },
  { id: 'commercial_office', label: 'Office' },
  { id: 'commercial_shop', label: 'Shop' },
  { id: 'warehouse', label: 'Warehouse' },
];

/** Homes have rooms and furnishing; a plot, shop or warehouse does not. */
export function isHome(type: PropertyType): boolean {
  return ['apartment', 'villa', 'independent_house', 'duplex', 'penthouse', 'builder_floor', 'serviced_apartment', 'farmhouse', 'other_residential'].includes(type);
}

/** What stops this step from continuing, in plain words; null when it can. */
export function stepProblem(step: number, draft: PostDraft): string | null {
  switch (step) {
    case 0:
      return draft.relationship === '' ? 'Choose who you are.' : null;
    case 1:
      if (draft.locality.trim() === '') return 'Enter the locality.';
      if (draft.city.trim() === '') return 'Enter the city.';
      if (draft.state.trim() === '') return 'Enter the state.';
      return draft.pincode !== '' && !/^[1-9][0-9]{5}$/.test(draft.pincode) ? 'A pincode is six digits, or leave it empty.' : null;
    case 2:
      if (parseRupeesToPaise(draft.price) === null) {
        return draft.purpose === 'rent' ? 'Enter the monthly rent in rupees.' : 'Enter the price in rupees.';
      }
      if (draft.deposit.trim() !== '' && parseRupeesToPaise(draft.deposit) === null) return 'Enter the deposit in rupees.';
      return draft.area.trim() !== '' && !/^\d+$/.test(draft.area.trim()) ? 'Enter the area in whole square feet.' : null;
    case 3:
      return draft.title.trim().length < 6 ? 'Give the listing a title people will recognise.' : null;
    default:
      return null;
  }
}

const TYPE_WORD: Partial<Record<PropertyType, string>> = {
  apartment: 'flat',
  villa: 'house',
  builder_floor: 'builder floor',
  plot: 'plot',
  pg: 'PG',
  commercial_office: 'office',
  commercial_shop: 'shop',
  warehouse: 'warehouse',
};

/** "2 BHK flat in Vidyanagar": suggested from the earlier steps; the poster can change it. */
export function suggestedTitle(draft: PostDraft): string {
  const word = TYPE_WORD[draft.propertyType] ?? 'property';
  const rooms = isHome(draft.propertyType) && draft.bedrooms ? `${draft.bedrooms} BHK ` : '';
  const place = draft.locality.trim() ? ` in ${draft.locality.trim()}` : '';
  const what = `${rooms}${word}`;
  return `${what.charAt(0).toUpperCase()}${what.slice(1)}${place}`;
}

/**
 * The request the API takes. Optional fields are left off rather than sent
 * empty: absent and blank are different answers to the server. Only call
 * once every step passes `stepProblem`.
 */
export function toRequest(draft: PostDraft): SubmitListingRequest {
  const price = parseRupeesToPaise(draft.price) ?? 0;
  const deposit = draft.deposit.trim() ? parseRupeesToPaise(draft.deposit) : null;
  const isRent = draft.purpose === 'rent';
  const home = isHome(draft.propertyType);
  return {
    relationship: draft.relationship as Relationship,
    purpose: draft.purpose,
    propertyType: draft.propertyType,
    title: draft.title.trim(),
    ...(draft.description.trim() ? { description: draft.description.trim() } : {}),
    localityPublic: draft.locality.trim(),
    city: draft.city.trim(),
    state: draft.state.trim(),
    ...(draft.pincode ? { pincode: draft.pincode } : {}),
    ...(isRent ? { monthlyRentPaise: price } : { salePricePaise: price }),
    ...(isRent && deposit !== null ? { securityDepositPaise: deposit } : {}),
    ...(home && draft.bedrooms ? { bedrooms: draft.bedrooms } : {}),
    ...(home && draft.bathrooms ? { bathrooms: draft.bathrooms } : {}),
    ...(home && draft.furnishing ? { furnishing: draft.furnishing } : {}),
    ...(draft.area.trim() ? { builtUpAreaSqft: Number(draft.area.trim()) } : {}),
    ...(draft.amenities.length ? { amenities: draft.amenities } : {}),
    ...(isRent && draft.tenants.length ? { preferredTenants: draft.tenants } : {}),
    ...(isRent && draft.isNonVegAllowed ? { nonVegAllowed: true } : {}),
    ...(isRent && draft.isPetsAllowed ? { petsAllowed: true } : {}),
    ...(draft.referralCode.trim() ? { referralCode: draft.referralCode.trim().toUpperCase() } : {}),
  };
}
