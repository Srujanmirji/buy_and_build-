import type { PublicListing } from '@buybuild/contracts/types';
import type { MarketplaceIconName } from '../../shared/components/MarketplaceIcon';

type PropertyType = PublicListing['propertyType'];

/**
 * What the Amenities and rules step asks, by kind of property.
 *
 * An office is not asked about a play area, a shop's tenants are not
 * "bachelors", and land is asked about its road and its fence. Amenities are
 * stored as these keys (a free list, so a new one needs no migration) and
 * shown with these labels wherever a listing is read.
 */
export type PropertyKind =
  | 'home'
  | 'house'
  | 'farmhouse'
  | 'office'
  | 'shop'
  | 'warehouse'
  | 'hospitality'
  | 'plot'
  | 'agricultural'
  | 'pg';

const KIND_OF: Record<PropertyType, PropertyKind> = {
  apartment: 'home',
  builder_floor: 'home',
  serviced_apartment: 'home',
  other_residential: 'home',
  villa: 'house',
  independent_house: 'house',
  duplex: 'home',
  penthouse: 'home',
  farmhouse: 'farmhouse',
  commercial_office: 'office',
  other_commercial: 'office',
  commercial_shop: 'shop',
  warehouse: 'warehouse',
  industrial: 'warehouse',
  hospitality: 'hospitality',
  plot: 'plot',
  agricultural: 'agricultural',
  pg: 'pg',
};

export function propertyKind(type: PropertyType | ''): PropertyKind | null {
  return type === '' ? null : KIND_OF[type];
}

/** Every amenity key, its words, and its icon on the listing page. */
export const AMENITIES: Readonly<Record<string, { label: string; icon: MarketplaceIconName }>> = {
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
};

const KIND_AMENITIES: Record<PropertyKind, readonly string[]> = {
  home: [
    'lift',
    'power_backup',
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
  ],
  house: [
    'garden',
    'terrace',
    'borewell',
    'solar',
    'servant_room',
    'power_backup',
    'cctv',
    'car_parking',
  ],
  farmhouse: ['garden', 'borewell', 'well', 'fencing', 'solar', 'caretaker_room'],
  office: [
    'power_backup',
    'lift',
    'central_ac',
    'conference_room',
    'pantry',
    'private_washroom',
    'reception',
    'fire_safety',
    'cctv',
    'wifi',
    'visitor_parking',
  ],
  shop: [
    'main_road_facing',
    'glass_front',
    'washroom',
    'power_backup',
    'car_parking',
    'high_footfall',
    'food_business_allowed',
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
  hospitality: [
    'kitchen',
    'restaurant',
    'air_conditioning',
    'lift',
    'power_backup',
    'car_parking',
    'swimming_pool',
  ],
  plot: [
    'corner_plot',
    'boundary_wall',
    'gated_layout',
    'approved_layout',
    'electricity',
    'water_connection',
    'wide_road',
  ],
  agricultural: [
    'borewell',
    'well',
    'fencing',
    'electricity',
    'irrigation',
    'trees_crops',
    'road_access',
  ],
  pg: [
    'wifi',
    'laundry',
    'housekeeping',
    'power_backup',
    'cctv',
    'ro_water',
    'tv',
    'fridge',
    'gym',
  ],
};

/** The amenities offered for this kind of property, as choices. */
export function amenityOptions(type: PropertyType | ''): Array<{ value: string; label: string }> {
  const kind = propertyKind(type);
  return kind === null
    ? []
    : KIND_AMENITIES[kind].map((value) => ({ value, label: AMENITIES[value]!.label }));
}

/** Only the ticks that fit this kind: changing an office back to a flat drops its loading dock. */
export function amenitiesFor(type: PropertyType | '', picked: readonly string[]): string[] {
  const kind = propertyKind(type);
  return kind === null ? [] : picked.filter((value) => KIND_AMENITIES[kind].includes(value));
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
  };
}
