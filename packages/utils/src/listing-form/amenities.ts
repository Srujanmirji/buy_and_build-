import type { PublicListing } from '@buybuild/contracts/types';
import { propertyKind, type PropertyKind } from './property-kind.ts';
import type { OwnerListingDraft } from './post-property.ts';

type PropertyType = PublicListing['propertyType'];

/**
 * What the Amenities and rules step asks, by kind of property.
 *
 * An office is not asked about a play area, a shop's tenants are not
 * "bachelors", and land is asked about its road and its fence. Amenities are
 * stored as these keys (a free list, so a new one needs no migration) and
 * shown with these labels wherever a listing is read.
 */
export { propertyKind, type PropertyKind };

/** The icons the amenity list uses; each must be a name the web's MarketplaceIcon draws (web tsc checks it where rendered). */
export type AmenityIconName =
  | 'alert'
  | 'arrow'
  | 'box'
  | 'brush'
  | 'building'
  | 'cart'
  | 'check'
  | 'compass'
  | 'droplet'
  | 'eye'
  | 'file'
  | 'grid'
  | 'home'
  | 'key'
  | 'layers'
  | 'lock'
  | 'monitor'
  | 'phone'
  | 'pin'
  | 'refresh'
  | 'ruler'
  | 'shield'
  | 'star'
  | 'sun'
  | 'truck'
  | 'user'
  | 'users'
  | 'wifi'
  | 'zap';

/** Every amenity key, its words, and its icon on the listing page. */
export const AMENITIES: Readonly<Record<string, { label: string; icon: AmenityIconName }>> = {
  lift: { label: 'Lift', icon: 'layers' },
  power_backup: { label: 'Power backup', icon: 'zap' },
  security: { label: '24×7 security', icon: 'shield' },
  cctv: { label: 'CCTV', icon: 'eye' },
  gym: { label: 'Gym', icon: 'users' },
  swimming_pool: { label: 'Swimming pool', icon: 'droplet' },
  park: { label: 'Park', icon: 'sun' },
  children_play_area: { label: 'Play area', icon: 'star' },
  club_house: { label: 'Club house', icon: 'building' },
  intercom: { label: 'Intercom', icon: 'phone' },
  gas_pipeline: { label: 'Piped gas', icon: 'zap' },
  rain_water_harvesting: { label: 'Rainwater harvesting', icon: 'droplet' },
  visitor_parking: { label: 'Visitor parking', icon: 'key' },
  internet: { label: 'Internet', icon: 'wifi' },
  car_parking: { label: 'Car parking', icon: 'key' },
  garden: { label: 'Garden', icon: 'sun' },
  terrace: { label: 'Private terrace', icon: 'home' },
  borewell: { label: 'Borewell', icon: 'droplet' },
  well: { label: 'Well', icon: 'droplet' },
  solar: { label: 'Solar power', icon: 'sun' },
  servant_room: { label: 'Servant room', icon: 'user' },
  caretaker_room: { label: 'Caretaker room', icon: 'user' },
  fencing: { label: 'Fencing', icon: 'grid' },
  central_ac: { label: 'Central AC', icon: 'sun' },
  conference_room: { label: 'Conference room', icon: 'users' },
  pantry: { label: 'Pantry', icon: 'home' },
  private_washroom: { label: 'Private washroom', icon: 'droplet' },
  washroom: { label: 'Washroom', icon: 'droplet' },
  reception: { label: 'Reception', icon: 'user' },
  fire_safety: { label: 'Fire safety', icon: 'shield' },
  wifi: { label: 'Wi-Fi', icon: 'wifi' },
  main_road_facing: { label: 'Main-road facing', icon: 'arrow' },
  glass_front: { label: 'Glass front', icon: 'eye' },
  high_footfall: { label: 'High footfall area', icon: 'users' },
  food_business_allowed: { label: 'Food business allowed', icon: 'check' },
  truck_access: { label: 'Truck access', icon: 'truck' },
  loading_dock: { label: 'Loading dock', icon: 'box' },
  three_phase_power: { label: '3-phase power', icon: 'zap' },
  high_ceiling: { label: 'High ceiling', icon: 'ruler' },
  fire_noc: { label: 'Fire NOC', icon: 'file' },
  water_connection: { label: 'Water connection', icon: 'droplet' },
  kitchen: { label: 'Kitchen', icon: 'home' },
  restaurant: { label: 'Restaurant', icon: 'home' },
  air_conditioning: { label: 'Air conditioning', icon: 'sun' },
  corner_plot: { label: 'Corner plot', icon: 'grid' },
  boundary_wall: { label: 'Boundary wall', icon: 'grid' },
  gated_layout: { label: 'Gated layout', icon: 'lock' },
  approved_layout: { label: 'Approved layout', icon: 'file' },
  electricity: { label: 'Electricity connection', icon: 'zap' },
  wide_road: { label: 'Wide road', icon: 'arrow' },
  irrigation: { label: 'Irrigation', icon: 'droplet' },
  trees_crops: { label: 'Trees / crops', icon: 'sun' },
  road_access: { label: 'Road access', icon: 'arrow' },
  laundry: { label: 'Laundry', icon: 'refresh' },
  housekeeping: { label: 'Housekeeping', icon: 'brush' },
  ro_water: { label: 'RO drinking water', icon: 'droplet' },
  tv: { label: 'TV', icon: 'monitor' },
  fridge: { label: 'Fridge', icon: 'box' },
  power_backup_partial: { label: 'Partial power backup', icon: 'zap' },
  power_backup_full: { label: 'Full power backup', icon: 'zap' },
  shopping_centre: { label: 'Shopping centre', icon: 'cart' },
  sewage_treatment: { label: 'Sewage treatment plant', icon: 'droplet' },
  sports_facility: { label: 'Sports facility', icon: 'users' },
  community_hall: { label: 'Community hall', icon: 'building' },
  recently_renovated: { label: 'Recently renovated', icon: 'brush' },
  vaastu_compliant: { label: 'Vaastu compliant', icon: 'compass' },
  false_ceiling: { label: 'False ceiling', icon: 'layers' },
  servant_entry: { label: 'Separate servant entry', icon: 'key' },
  private_garden: { label: 'Private garden', icon: 'sun' },
  corner_property: { label: 'Corner property', icon: 'grid' },
  ups: { label: 'UPS', icon: 'zap' },
  dg_backup: { label: 'Diesel generator backup', icon: 'zap' },
  oxygen_duct: { label: 'Oxygen duct', icon: 'refresh' },
  fire_sensors: { label: 'Fire sensors', icon: 'alert' },
  security_personnel: { label: 'Security personnel', icon: 'shield' },
  water_storage: { label: 'Water storage', icon: 'droplet' },
  cafeteria: { label: 'Cafeteria', icon: 'box' },
  near_metro: { label: 'Near a metro station', icon: 'pin' },
  near_school: { label: 'Near a school', icon: 'pin' },
  near_hospital: { label: 'Near a hospital', icon: 'pin' },
  near_market: { label: 'Near a market', icon: 'pin' },
  near_railway_station: { label: 'Near a railway station', icon: 'pin' },
  near_bus_stop: { label: 'Near a bus stop', icon: 'pin' },
  near_highway: { label: 'Near a highway', icon: 'pin' },
  near_mall: { label: 'Near a mall', icon: 'pin' },
  internal_roads: { label: 'Internal roads', icon: 'arrow' },
};

/**
 * Ticks a newer question asks instead are not offered here (onboarding PR 5a):
 * an office's pantry, washrooms and lifts, a shop's washroom and main-road
 * frontage, land's electricity, a plot's water connection, a PG's laundry and
 * housekeeping, and a house's servant room. Their labels stay in AMENITIES so
 * an older listing still reads; legacyAmenityAnswers carries over what it can,
 * and LEGACY_KEYS keeps the rest until the newer question is answered.
 */
const KIND_AMENITIES: Record<PropertyKind, readonly string[]> = {
  home: [
    'lift',
    'security',
    'cctv',
    'gym',
    'swimming_pool',
    'park',
    'children_play_area',
    'club_house',
    'intercom',
    'gas_pipeline',
    'rain_water_harvesting',
    'visitor_parking',
    'internet',
    'fire_safety',
    'shopping_centre',
    'sewage_treatment',
    'sports_facility',
    'community_hall',
    'garden',
  ],
  house: ['garden', 'terrace', 'borewell', 'solar', 'cctv', 'car_parking'],
  farmhouse: ['garden', 'borewell', 'well', 'fencing', 'solar', 'caretaker_room'],
  office: [
    'central_ac',
    'conference_room',
    'reception',
    'fire_safety',
    'cctv',
    'wifi',
    'visitor_parking',
    'ups',
    'dg_backup',
    'oxygen_duct',
    'fire_sensors',
    'security_personnel',
    'water_storage',
    'vaastu_compliant',
    'cafeteria',
  ],
  shop: [
    'glass_front',
    'car_parking',
    'high_footfall',
    'food_business_allowed',
    'water_storage',
    'internet',
    'vaastu_compliant',
    'security_personnel',
    'cctv',
    'dg_backup',
    'cafeteria',
  ],
  warehouse: [
    'truck_access',
    'loading_dock',
    'three_phase_power',
    'high_ceiling',
    'fire_noc',
    'security',
    'cctv',
    'water_connection',
  ],
  hospitality: ['kitchen', 'restaurant', 'air_conditioning', 'lift', 'car_parking', 'swimming_pool'],
  plot: ['corner_plot', 'boundary_wall', 'gated_layout', 'approved_layout', 'wide_road', 'internal_roads', 'security'],
  agricultural: ['borewell', 'well', 'fencing', 'irrigation', 'trees_crops', 'road_access'],
  pg: ['wifi', 'cctv', 'ro_water', 'tv', 'fridge', 'gym', 'corner_property'],
};

/**
 * The amenities a search can narrow by, on the website and in the app: ticks
 * the post form offers for that kind of property, plus the full power-backup
 * level, which the form stores as its own key.
 */
export const SEARCH_AMENITY_KEYS: Record<'home' | 'pg' | 'commercial' | 'land', readonly string[]> = {
  home: ['lift', 'security', 'cctv', 'gym', 'swimming_pool', 'park', 'children_play_area', 'club_house', 'gas_pipeline', 'visitor_parking', 'rain_water_harvesting', 'power_backup_full'],
  pg: ['wifi', 'cctv', 'ro_water', 'tv', 'fridge', 'gym', 'power_backup_full'],
  commercial: ['central_ac', 'conference_room', 'reception', 'fire_safety', 'wifi', 'dg_backup', 'power_backup_full', 'truck_access', 'loading_dock', 'three_phase_power', 'high_ceiling'],
  land: ['corner_plot', 'boundary_wall', 'gated_layout', 'approved_layout', 'wide_road', 'internal_roads', 'borewell', 'fencing', 'irrigation', 'road_access'],
};

const HOME_FEATURES = [
  'recently_renovated',
  'vaastu_compliant',
  'high_ceiling',
  'false_ceiling',
  'servant_entry',
  'central_ac',
  'corner_property',
];

/** What the home itself is like, asked apart from what the building offers. A house's own garden is its "Garden". */
const KIND_FEATURES: Partial<Record<PropertyKind, readonly string[]>> = {
  home: [...HOME_FEATURES, 'private_garden'],
  house: HOME_FEATURES,
};

/** What a shop is close to, which is what walks in through its door. */
const KIND_NEARBY: Partial<Record<PropertyKind, readonly string[]>> = {
  shop: [
    'near_metro',
    'near_school',
    'near_hospital',
    'near_market',
    'near_railway_station',
    'near_bus_stop',
    'near_highway',
    'near_mall',
  ],
};

/** Kinds asked "Power backup": None, Partial or Full, stored as one of these keys. */
const POWER_KINDS: readonly PropertyKind[] = ['home', 'house', 'office', 'shop', 'hospitality', 'pg'];
const POWER_KEYS: Record<'partial' | 'full', string> = { partial: 'power_backup_partial', full: 'power_backup_full' };
/** Ticked before the level was asked; kept as it is until the poster picks a level. */
const LEGACY_POWER = 'power_backup';

export type PowerBackup = '' | 'none' | 'partial' | 'full';
export const POWER_BACKUP_OPTIONS: ReadonlyArray<{ value: Exclude<PowerBackup, ''>; label: string }> = [
  { value: 'none', label: 'None' },
  { value: 'partial', label: 'Partial' },
  { value: 'full', label: 'Full' },
];

/** The level the amenities say, or '' when they say none (an old plain "Power backup" included). */
export function powerBackupOf(amenities: readonly string[]): '' | 'partial' | 'full' {
  if (amenities.includes(POWER_KEYS.full)) return 'full';
  return amenities.includes(POWER_KEYS.partial) ? 'partial' : '';
}

/** The amenities with this level in place of any earlier one, the old plain tick included. */
export function withPowerBackup(amenities: readonly string[], level: PowerBackup): string[] {
  const rest = amenities.filter((key) => key !== LEGACY_POWER && key !== POWER_KEYS.partial && key !== POWER_KEYS.full);
  return level === 'partial' || level === 'full' ? [...rest, POWER_KEYS[level]] : rest;
}

type Option = { value: string; label: string };

/** One fieldset of the step's ticks; every group stores into the same `amenities` list. */
export interface AmenityGroup {
  name: 'amenities' | 'features' | 'nearby';
  legend: string;
  options: Option[];
}

const inGroup = (group: AmenityGroup, key: string) => group.options.some((option) => option.value === key);

/** The ticks this group shows. */
export function groupTicks(group: AmenityGroup, amenities: readonly string[]): string[] {
  return amenities.filter((key) => inGroup(group, key));
}

/** The amenities with this group's ticks replaced: the others, an old plain "Power backup" and any tick from another kind stay. */
export function groupPatch(group: AmenityGroup, amenities: readonly string[], values: readonly string[]): string[] {
  return [...amenities.filter((key) => !inGroup(group, key)), ...values];
}

/** The level shown: "None" stores no amenity key, so the draft remembers it; Partial and Full come from the amenities. */
export function powerBackupValue(amenities: readonly string[], noPowerBackup: boolean): PowerBackup {
  return powerBackupOf(amenities) || (noPowerBackup ? 'none' : '');
}

const asOptions = (keys: readonly string[]): Option[] => keys.map((value) => ({ value, label: AMENITIES[value]!.label }));

/** The ticks offered for this kind of property, in their fieldsets. */
export function amenityGroups(type: PropertyType | ''): AmenityGroup[] {
  const kind = propertyKind(type);
  if (kind === null) return [];
  const isLand = kind === 'plot' || kind === 'agricultural';
  const groups: AmenityGroup[] = [
    { name: 'amenities', legend: isLand ? 'Features' : 'Amenities', options: asOptions(KIND_AMENITIES[kind]) },
    { name: 'features', legend: 'Property features', options: asOptions(KIND_FEATURES[kind] ?? []) },
    { name: 'nearby', legend: 'Nearby', options: asOptions(KIND_NEARBY[kind] ?? []) },
  ];
  return groups.filter((group) => group.options.length > 0);
}

/** Every tick offered for this kind of property, as choices. */
export function amenityOptions(type: PropertyType | ''): Option[] {
  return amenityGroups(type).flatMap((group) => group.options);
}

/**
 * Old ticks a newer question asks with no faithful answer to carry them into:
 * never offered, but kept on a saved listing until that question is answered.
 */
const LEGACY_KEYS: Partial<Record<PropertyKind, readonly string[]>> = {
  office: ['pantry', 'private_washroom', 'lift'],
  shop: ['washroom'],
  plot: ['electricity', 'water_connection'],
  agricultural: ['electricity'],
};

type ReplacingAnswers = Pick<
  OwnerListingDraft,
  | 'propertyType'
  | 'amenities'
  | 'pantry'
  | 'privateWashrooms'
  | 'sharedWashrooms'
  | 'passengerLifts'
  | 'serviceLifts'
  | 'electricityConnection'
  | 'waterSupply'
>;

const filled = (...texts: string[]) => texts.some((text) => text.trim() !== '');

/** Whether the question that replaced a legacy tick has an answer. */
const ANSWERED: Record<string, (draft: ReplacingAnswers) => boolean> = {
  pantry: (draft) => draft.pantry !== '',
  private_washroom: (draft) => filled(draft.privateWashrooms),
  washroom: (draft) => filled(draft.privateWashrooms, draft.sharedWashrooms),
  lift: (draft) => filled(draft.passengerLifts, draft.serviceLifts),
  electricity: (draft) => draft.electricityConnection !== '',
  water_connection: (draft) => draft.waterSupply !== '',
};

/** Every key this kind may send: its ticks, its power-backup level, an old plain "Power backup" and its legacy ticks. */
function kindKeys(kind: PropertyKind): readonly string[] {
  const ticks = [
    ...KIND_AMENITIES[kind],
    ...(KIND_FEATURES[kind] ?? []),
    ...(KIND_NEARBY[kind] ?? []),
    ...(LEGACY_KEYS[kind] ?? []),
  ];
  return POWER_KINDS.includes(kind) ? [...ticks, LEGACY_POWER, POWER_KEYS.partial, POWER_KEYS.full] : ticks;
}

/** Only the ticks that fit this kind: changing an office back to a flat drops its loading dock. */
export function amenitiesFor(type: PropertyType | '', picked: readonly string[]): string[] {
  const kind = propertyKind(type);
  if (kind === null) return [];
  const keys = kindKeys(kind);
  return picked.filter((value) => keys.includes(value));
}

/** The ticks to send: amenitiesFor, less a legacy tick whose newer question now has its answer. */
export function amenitiesToSend(draft: ReplacingAnswers): string[] {
  const kind = propertyKind(draft.propertyType);
  const legacy = kind === null ? [] : (LEGACY_KEYS[kind] ?? []);
  return amenitiesFor(draft.propertyType, draft.amenities).filter(
    (key) => !(legacy.includes(key) && ANSWERED[key]?.(draft)),
  );
}

export type OtherRoom = NonNullable<PublicListing['otherRooms']>[number];
export type Overlooking = NonNullable<PublicListing['overlooking']>[number];

export const OTHER_ROOM_OPTIONS: ReadonlyArray<{ value: OtherRoom; label: string }> = [
  { value: 'pooja', label: 'Pooja room' },
  { value: 'study', label: 'Study room' },
  { value: 'servant', label: 'Servant room' },
  { value: 'store', label: 'Store room' },
];
export const OVERLOOKING_OPTIONS: ReadonlyArray<{ value: Overlooking; label: string }> = [
  { value: 'pool', label: 'Pool' },
  { value: 'park', label: 'Park' },
  { value: 'club', label: 'Club house' },
  { value: 'main_road', label: 'Main road' },
  { value: 'other', label: 'Something else' },
];

type LegacyAnswers = Pick<OwnerListingDraft, 'amenities' | 'otherRooms' | 'isMainRoadFacing' | 'pgServices'>;

/**
 * A saved listing's ticks that a newer question now asks, moved into that
 * question where the tick says exactly what it would answer: a house's servant
 * room (added to the other rooms), a shop's main-road frontage (when that is
 * unanswered), a PG's laundry and housekeeping (added to its services as
 * laundry and room cleaning). The other replaced ticks have no faithful answer
 * (dry or wet pantry, how many washrooms or lifts, which electricity or water
 * supply), so LEGACY_KEYS keeps them until the newer question is answered. An
 * old plain "Power backup" stays as it is.
 */
export function legacyAmenityAnswers(draft: OwnerListingDraft): LegacyAnswers {
  const kind = propertyKind(draft.propertyType);
  const has = (key: string, on: PropertyKind) => kind === on && draft.amenities.includes(key);
  const servant = has('servant_room', 'house');
  const mainRoad = has('main_road_facing', 'shop');
  const services: OwnerListingDraft['pgServices'] = [
    ...(has('laundry', 'pg') ? (['laundry'] as const) : []),
    ...(has('housekeeping', 'pg') ? (['room_cleaning'] as const) : []),
  ];
  const moved = new Set([
    ...(servant ? ['servant_room'] : []),
    ...(mainRoad ? ['main_road_facing'] : []),
    ...(kind === 'pg' ? ['laundry', 'housekeeping'] : []),
  ]);
  return {
    amenities: draft.amenities.filter((key) => !moved.has(key)),
    otherRooms: servant && !draft.otherRooms.includes('servant') ? [...draft.otherRooms, 'servant'] : draft.otherRooms,
    isMainRoadFacing: mainRoad && draft.isMainRoadFacing === '' ? 'yes' : draft.isMainRoadFacing,
    pgServices: [...draft.pgServices, ...services.filter((service) => !draft.pgServices.includes(service))],
  };
}

export function amenityLabel(key: string): string | undefined {
  return AMENITIES[key]?.label;
}

/** Which of the step's other questions this kind is asked. */
export interface AmenityQuestions {
  facing: boolean;
  age: boolean;
  water: boolean;
  gated: boolean;
  /** Rented homes only: who can rent, pets. */
  homeRules: boolean;
  nonVeg: boolean;
  maintenance: boolean;
  lockIn: boolean;
  notice: boolean;
  /** Gate time and overnight guests. */
  pgRules: boolean;
  /** None, partial or full, in place of a plain "Power backup" tick. */
  powerBackup: boolean;
  /** Pooja, study, servant or store room: homes only. */
  otherRooms: boolean;
  /** What the home looks out on; not a farmhouse, which looks out on its own land. */
  overlooking: boolean;
}

const BUILDING: readonly PropertyKind[] = [
  'home',
  'house',
  'farmhouse',
  'office',
  'shop',
  'warehouse',
  'hospitality',
];
const LIVED_IN: readonly PropertyKind[] = ['home', 'house', 'farmhouse'];

export function amenityQuestions(
  type: PropertyType | '',
  purpose: 'rent' | 'sale',
): AmenityQuestions {
  const kind = propertyKind(type);
  const isRent = purpose === 'rent';
  const is = (...kinds: PropertyKind[]) => kind !== null && kinds.includes(kind);
  return {
    facing: kind !== null && kind !== 'pg',
    age: kind !== null && BUILDING.includes(kind),
    // Land is asked too, where "None" is an answer (onboarding PR 4a).
    water: is('home', 'house', 'farmhouse', 'plot', 'agricultural'),
    gated: is('home', 'house'),
    homeRules: isRent && kind !== null && LIVED_IN.includes(kind),
    nonVeg: isRent && (is('pg') || (kind !== null && LIVED_IN.includes(kind))),
    maintenance: isRent && is('home', 'house', 'office', 'shop'),
    lockIn: isRent && kind !== null && kind !== 'pg',
    notice: isRent,
    pgRules: is('pg'),
    powerBackup: kind !== null && POWER_KINDS.includes(kind),
    otherRooms: is('home', 'house', 'farmhouse'),
    overlooking: is('home', 'house'),
  };
}

type WaterSupply = OwnerListingDraft['waterSupply'];
const WATER_OPTIONS: ReadonlyArray<{ value: Exclude<WaterSupply, ''>; label: string }> = [
  { value: 'corporation', label: 'Corporation' },
  { value: 'borewell', label: 'Borewell' },
  { value: 'both', label: 'Both' },
];

/** The water supply answers; land may have none at all. */
export function waterOptions(type: PropertyType | ''): ReadonlyArray<{ value: Exclude<WaterSupply, ''>; label: string }> {
  const kind = propertyKind(type);
  return kind === 'plot' || kind === 'agricultural' ? [...WATER_OPTIONS, { value: 'none', label: 'None' }] : WATER_OPTIONS;
}

/** A rule's two answers in its own words: "Allowed" and "Not allowed", or "Yes" and "No". */
export function ruleChoices(yes: string, no: string): ReadonlyArray<{ value: 'yes' | 'no'; label: string }> {
  return [
    { value: 'yes', label: yes },
    { value: 'no', label: no },
  ];
}

const RULES_HEADING: Partial<Record<PropertyKind, string>> = {
  home: 'House rules',
  house: 'House rules',
  farmhouse: 'House rules',
  pg: 'PG rules',
};

/** What a rental's rules are called, by kind: a shop has no "house" rules. */
export function rulesHeading(type: PropertyType | ''): string {
  const kind = propertyKind(type);
  return (kind === null ? undefined : RULES_HEADING[kind]) ?? 'Lease rules';
}

/** A commercial lease runs longer: up to 120 months of lock-in, so three digits. */
export function lockInDigits(category: OwnerListingDraft['category']): number {
  return category === 'commercial' ? 3 : 2;
}
