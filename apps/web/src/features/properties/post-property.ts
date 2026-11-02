import type { FurnishingItems, SubmitListingRequest } from '@buybuild/contracts/types';
import { parseRupeesToPaise } from '@buybuild/utils/formatters';
import type { ListingFields } from '../../shared/lib/listing-request';

/**
 * The owner's post-property form: what it holds, what each step needs, and
 * how it becomes a listing.
 *
 * Kept apart from the page so the rules can be tested without rendering it.
 * Every field is the text the owner typed; numbers are parsed only when the
 * listing is sent, so a half-typed price never becomes a wrong one.
 */
type PropertyType = SubmitListingRequest['propertyType'];
export type Category = 'residential' | 'commercial' | 'plot';
export type PostStep = 'basics' | 'details' | 'photos';
export const POST_STEPS: readonly PostStep[] = ['basics', 'details', 'photos'];

export const CATEGORIES: ReadonlyArray<{
  id: Category;
  label: string;
  types: ReadonlyArray<{ value: PropertyType; label: string }>;
}> = [
  {
    id: 'residential',
    label: 'Residential',
    types: [
      { value: 'apartment', label: 'Flat / Apartment' },
      { value: 'villa', label: 'Independent house / Villa' },
    ],
  },
  {
    id: 'commercial',
    label: 'Commercial',
    types: [
      { value: 'commercial_office', label: 'Office' },
      { value: 'commercial_shop', label: 'Shop' },
      { value: 'warehouse', label: 'Warehouse' },
      { value: 'industrial', label: 'Industrial' },
    ],
  },
  {
    id: 'plot',
    label: 'Plot / Land',
    types: [
      { value: 'plot', label: 'Plot' },
      { value: 'agricultural', label: 'Agricultural land' },
    ],
  },
];

export type YesNo = '' | 'yes' | 'no';
export type TenantKind = 'family' | 'bachelor_men' | 'bachelor_women' | 'company';
export type Facing = 'north' | 'south' | 'east' | 'west' | 'north_east' | 'north_west' | 'south_east' | 'south_west';

export const TENANT_OPTIONS: ReadonlyArray<{ value: TenantKind; label: string }> = [
  { value: 'family', label: 'Family' },
  { value: 'bachelor_men', label: 'Bachelors (men)' },
  { value: 'bachelor_women', label: 'Bachelors (women)' },
  { value: 'company', label: 'Company lease' },
];

export const FACING_OPTIONS: ReadonlyArray<{ value: Facing; label: string }> = [
  { value: 'east', label: 'East' },
  { value: 'north', label: 'North' },
  { value: 'north_east', label: 'North-east' },
  { value: 'north_west', label: 'North-west' },
  { value: 'south', label: 'South' },
  { value: 'south_east', label: 'South-east' },
  { value: 'south_west', label: 'South-west' },
  { value: 'west', label: 'West' },
];

/** Stored as these keys and shown in words; the listing page humanises them. */
export const AMENITY_OPTIONS: ReadonlyArray<{ value: string; label: string }> = [
  { value: 'lift', label: 'Lift' },
  { value: 'power_backup', label: 'Power backup' },
  { value: 'security', label: '24×7 security' },
  { value: 'cctv', label: 'CCTV' },
  { value: 'gym', label: 'Gym' },
  { value: 'swimming_pool', label: 'Swimming pool' },
  { value: 'park', label: 'Park' },
  { value: 'children_play_area', label: 'Play area' },
  { value: 'club_house', label: 'Club house' },
  { value: 'intercom', label: 'Intercom' },
  { value: 'gas_pipeline', label: 'Piped gas' },
  { value: 'rain_water_harvesting', label: 'Rainwater harvesting' },
  { value: 'visitor_parking', label: 'Visitor parking' },
  { value: 'internet', label: 'Internet' },
];

/** What can come with a furnished home; the keys are the contract's FurnishingItems. */
export const FURNISHING_ITEMS: ReadonlyArray<{ value: keyof FurnishingItems; label: string }> = [
  { value: 'fan', label: 'Fan' },
  { value: 'light', label: 'Light' },
  { value: 'ac', label: 'AC' },
  { value: 'bed', label: 'Bed' },
  { value: 'wardrobe', label: 'Wardrobe' },
  { value: 'tv', label: 'TV' },
  { value: 'fridge', label: 'Fridge' },
  { value: 'washing_machine', label: 'Washing machine' },
  { value: 'geyser', label: 'Geyser' },
  { value: 'sofa', label: 'Sofa' },
  { value: 'dining_table', label: 'Dining table' },
  { value: 'modular_kitchen', label: 'Modular kitchen' },
  { value: 'chimney', label: 'Chimney' },
  { value: 'microwave', label: 'Microwave' },
  { value: 'water_purifier', label: 'Water purifier' },
  { value: 'exhaust_fan', label: 'Exhaust fan' },
  { value: 'curtains', label: 'Curtains' },
  { value: 'gas_stove', label: 'Gas stove' },
];

/** The most of any one item a listing can claim; the API refuses more. */
export const FURNISHING_ITEM_MAX = 20;

export interface OwnerListingDraft {
  purpose: 'rent' | 'sale';
  category: Category;
  propertyType: PropertyType | '';
  pincode: string;
  /** Filled from the pincode, never typed: the district and state India Post gives. */
  city: string;
  state: string;
  locality: string;
  /** From "Use my current location", as text so a saved draft restores it; '' when not taken. */
  latitude: string;
  longitude: string;
  price: string;
  /** '' unsaid, '0' a 1 RK, '5' five or more. */
  bedrooms: string;
  bathrooms: string;
  area: string;
  furnishing: '' | NonNullable<SubmitListingRequest['furnishing']>;
  parking: '' | 'none' | 'two_wheeler' | 'four_wheeler' | 'both';
  availableFrom: string;
  deposit: string;
  maintenance: string;
  possession: '' | 'ready' | 'under_construction';
  carpetArea: string;
  floor: string;
  totalFloors: string;
  facing: '' | Facing;
  ageYears: string;
  balconies: string;
  amenities: string[];
  /** Item key to count, for a semi- or fully furnished home. Absent is not included. */
  furnishingItems: Record<string, number>;
  /** Rental house rules. '' is unanswered, which is not the same as 'no'. */
  tenants: TenantKind[];
  nonVeg: YesNo;
  pets: YesNo;
  /** 'none' is a home with no maintenance charge at all. */
  maintenanceIncluded: YesNo | 'none';
  waterSupply: '' | 'corporation' | 'borewell' | 'both';
  gatedSecurity: YesNo;
  lockInMonths: string;
  noticeMonths: string;
  title: string;
  description: string;
  isOwner: boolean;
}

export const EMPTY_DRAFT: OwnerListingDraft = {
  purpose: 'rent',
  category: 'residential',
  propertyType: '',
  pincode: '',
  city: '',
  state: '',
  locality: '',
  latitude: '',
  longitude: '',
  price: '',
  bedrooms: '',
  bathrooms: '',
  area: '',
  furnishing: '',
  parking: '',
  availableFrom: '',
  deposit: '',
  maintenance: '',
  possession: '',
  carpetArea: '',
  floor: '',
  totalFloors: '',
  facing: '',
  ageYears: '',
  balconies: '',
  amenities: [],
  furnishingItems: {},
  tenants: [],
  nonVeg: '',
  pets: '',
  maintenanceIncluded: '',
  waterSupply: '',
  gatedSecurity: '',
  lockInMonths: '',
  noticeMonths: '',
  title: '',
  description: '',
  isOwner: false,
};

export const MAX_PHOTOS = 20;

const isHome = (draft: OwnerListingDraft) => draft.category === 'residential';
const isPlot = (draft: OwnerListingDraft) => draft.category === 'plot';

/** Whole, positive and believable: an area of 0 or "about 1200" is not one. */
function wholeNumber(text: string): number | undefined {
  const value = Number(text.replace(/[,\s]/g, ''));
  return text.trim() !== '' && Number.isInteger(value) && value > 0 ? value : undefined;
}

/** What is still missing on a step, as words the owner can act on. Empty means done. */
export function stepErrors(step: PostStep, draft: OwnerListingDraft): Partial<Record<keyof OwnerListingDraft, string>> {
  const errors: Partial<Record<keyof OwnerListingDraft, string>> = {};

  if (step === 'basics') {
    if (draft.propertyType === '') errors.propertyType = 'Choose what kind of property it is.';
    if (!/^[1-9]\d{5}$/.test(draft.pincode)) errors.pincode = 'Enter the 6-digit pincode.';
    else if (draft.city === '') errors.pincode = 'We could not find that pincode. Check it and try again.';
    if (draft.locality.trim() === '') errors.locality = 'Enter the area or locality, e.g. Vidyanagar.';
    if (parseRupeesToPaise(draft.price) === null) {
      errors.price = draft.purpose === 'rent' ? 'Enter the monthly rent.' : 'Enter the asking price.';
    }
  }

  if (step === 'details') {
    if (isHome(draft) && draft.bedrooms === '') errors.bedrooms = 'Choose how many bedrooms.';
    if (wholeNumber(draft.area) === undefined) {
      errors.area = isPlot(draft) ? 'Enter the plot area in sq ft.' : 'Enter the built-up area in sq ft.';
    }
    for (const field of ['deposit', 'maintenance'] as const) {
      if (draft[field].trim() !== '' && parseRupeesToPaise(draft[field]) === null) {
        errors[field] = 'Enter an amount in rupees, or leave it empty.';
      }
    }
  }

  if (step === 'photos') {
    const title = draft.title.trim();
    if (title.length < 3 || title.length > 200) errors.title = 'Give the listing a title of 3 to 200 characters.';
    if (!draft.isOwner) errors.isOwner = 'Confirm that you own this property.';
  }

  return errors;
}

/** "2 BHK flat for rent in Vidyanagar" — a title nobody has to think of. */
export function suggestedTitle(draft: OwnerListingDraft): string {
  const type = CATEGORIES.flatMap((category) => category.types).find(
    (option) => option.value === draft.propertyType,
  );
  const noun = type ? type.label.split(' / ')[0]!.toLowerCase() : 'property';
  const rooms =
    isHome(draft) && draft.bedrooms !== ''
      ? draft.bedrooms === '0'
        ? '1 RK '
        : `${draft.bedrooms === '5' ? '5+' : draft.bedrooms} BHK `
      : '';
  const place = draft.locality.trim();

  return `${rooms}${noun} for ${draft.purpose === 'rent' ? 'rent' : 'sale'}${place ? ` in ${place}` : ''}`
    .replace(/^./, (first) => first.toUpperCase());
}

/** The draft as the shared request mapping takes it. Call only once every step is valid. */
export function toFields(draft: OwnerListingDraft): ListingFields {
  const isRent = draft.purpose === 'rent';
  const price = parseRupeesToPaise(draft.price) ?? undefined;
  const money = (text: string) => (text.trim() === '' ? undefined : (parseRupeesToPaise(text) ?? undefined));

  return {
    purpose: draft.purpose,
    propertyType: draft.propertyType as PropertyType,
    // Only owners post here — agents have their own portal. The checkbox on
    // the last step is what makes this true.
    relationship: 'owner',
    title: draft.title,
    description: draft.description,
    localityPublic: draft.locality,
    city: draft.city,
    state: draft.state,
    pincode: draft.pincode,
    latitude: draft.latitude === '' ? undefined : Number(draft.latitude),
    longitude: draft.longitude === '' ? undefined : Number(draft.longitude),
    salePricePaise: isRent ? undefined : price,
    monthlyRentPaise: isRent ? price : undefined,
    securityDepositPaise: isRent ? money(draft.deposit) : undefined,
    maintenancePaise: isPlot(draft)
      ? undefined
      : draft.maintenanceIncluded === 'none'
        ? 0
        : money(draft.maintenance),
    availableFrom: isRent ? draft.availableFrom || undefined : undefined,
    bedrooms: isHome(draft) && draft.bedrooms !== '' ? Number(draft.bedrooms) : undefined,
    bathrooms: isHome(draft) ? wholeNumber(draft.bathrooms) : undefined,
    builtUpAreaSqft: isPlot(draft) ? undefined : wholeNumber(draft.area),
    plotAreaSqft: isPlot(draft) ? wholeNumber(draft.area) : undefined,
    furnishing: isPlot(draft) ? undefined : draft.furnishing || undefined,
    parking: isPlot(draft) ? undefined : draft.parking || undefined,
    possession: isRent ? undefined : draft.possession || undefined,
    carpetAreaSqft: isPlot(draft) ? undefined : wholeNumber(draft.carpetArea),
    propertyFloor: isPlot(draft) ? undefined : floorNumber(draft.floor),
    totalFloors: isPlot(draft) ? undefined : wholeNumber(draft.totalFloors),
    facing: draft.facing || undefined,
    propertyAgeYears: isPlot(draft) ? undefined : countOf(draft.ageYears),
    balconies: isHome(draft) ? countOf(draft.balconies) : undefined,
    amenities: draft.amenities,
    // Only a furnished home has items; switching back to unfurnished drops them.
    furnishingItems:
      !isPlot(draft) && (draft.furnishing === 'semi_furnished' || draft.furnishing === 'fully_furnished')
        ? draft.furnishingItems
        : undefined,
    preferredTenants: isRent && draft.tenants.length ? draft.tenants : undefined,
    nonVegAllowed: isRent ? yesNo(draft.nonVeg) : undefined,
    petsAllowed: isRent ? yesNo(draft.pets) : undefined,
    isMaintenanceIncluded:
      isRent && draft.maintenanceIncluded !== 'none' ? yesNo(draft.maintenanceIncluded) : undefined,
    waterSupply: isPlot(draft) ? undefined : draft.waterSupply || undefined,
    hasGatedSecurity: isPlot(draft) ? undefined : yesNo(draft.gatedSecurity),
    lockInMonths: isRent ? countOf(draft.lockInMonths) : undefined,
    noticeMonths: isRent ? countOf(draft.noticeMonths) : undefined,
  };
}

/** A count where 0 is a real answer: a new building, no balcony, no lock-in. */
function countOf(text: string): number | undefined {
  const value = Number(text.trim());
  return text.trim() !== '' && Number.isInteger(value) && value >= 0 ? value : undefined;
}

/** "G" or 0 is the ground floor. */
function floorNumber(text: string): number | undefined {
  return /^g$/i.test(text.trim()) ? 0 : countOf(text);
}

function yesNo(answer: YesNo): boolean | undefined {
  return answer === '' ? undefined : answer === 'yes';
}

const DRAFT_KEY = 'buybuild_owner_listing_draft_v1';

/**
 * The unfinished form, in this browser only. Photos are not kept: a file
 * picked once cannot be stored, so the last step says to pick them again.
 */
export function loadDraft(): OwnerListingDraft {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : null;
    if (parsed === null || typeof parsed !== 'object') return EMPTY_DRAFT;
    // Only the keys this version knows, each with the type it expects.
    const saved = parsed as Record<string, unknown>;
    const restored = { ...EMPTY_DRAFT };
    for (const key of Object.keys(EMPTY_DRAFT) as (keyof OwnerListingDraft)[]) {
      if (typeof saved[key] === typeof EMPTY_DRAFT[key]) {
        (restored as Record<string, unknown>)[key] = saved[key];
      }
    }
    // A choice from an older version of the form, or an edited one, is dropped
    // rather than sent: the server would refuse it at the very last step.
    const category = CATEGORIES.find((option) => option.id === restored.category);
    if (restored.purpose !== 'rent' && restored.purpose !== 'sale') restored.purpose = EMPTY_DRAFT.purpose;
    if (!category) restored.category = EMPTY_DRAFT.category;
    if (!category?.types.some((option) => option.value === restored.propertyType)) restored.propertyType = '';
    // Lists from an older or edited draft keep only values this form offers.
    restored.amenities = Array.isArray(saved.amenities)
      ? saved.amenities.filter((value): value is string => AMENITY_OPTIONS.some((option) => option.value === value))
      : [];
    restored.furnishingItems = Object.fromEntries(
      Object.entries(saved.furnishingItems && typeof saved.furnishingItems === 'object' ? saved.furnishingItems : {}).filter(
        (entry): entry is [string, number] =>
          FURNISHING_ITEMS.some((option) => option.value === entry[0]) &&
          Number.isInteger(entry[1]) &&
          (entry[1] as number) >= 1 &&
          (entry[1] as number) <= FURNISHING_ITEM_MAX,
      ),
    );
    restored.tenants = Array.isArray(saved.tenants)
      ? saved.tenants.filter((value): value is TenantKind => TENANT_OPTIONS.some((option) => option.value === value))
      : [];
    return restored;
  } catch {
    return EMPTY_DRAFT;
  }
}

/** False when the browser refused: private mode, or storage full. */
export function saveDraft(draft: OwnerListingDraft): boolean {
  try {
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    return true;
  } catch {
    return false;
  }
}

export function clearDraft(): void {
  try {
    localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Nothing to clear in a browser that never stored it.
  }
}
