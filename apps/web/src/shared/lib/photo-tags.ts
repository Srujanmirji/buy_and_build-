import type { ListingPhotoTag } from '@buybuild/contracts/types';
import type { PropertyKind } from '@buybuild/utils/listing-form/property-kind';

/** What a photo shows, in the words the owner and buyers read. */
export const PHOTO_TAG_LABELS: Record<ListingPhotoTag, string> = {
  exterior: 'Exterior',
  building: 'Building',
  entrance: 'Entrance',
  living_room: 'Living room',
  dining_room: 'Dining room',
  bedroom: 'Bedroom',
  bathroom: 'Bathroom',
  kitchen: 'Kitchen',
  balcony: 'Balcony',
  view: 'View',
  parking: 'Parking',
  amenities: 'Amenities',
  common_area: 'Common area',
  single_room: 'Single room',
  double_sharing_room: 'Double sharing room',
  triple_sharing_room: 'Triple sharing room',
  reception: 'Reception',
  workstations: 'Workstations',
  cabin: 'Cabin',
  meeting_room: 'Meeting room',
  pantry: 'Pantry',
  washroom: 'Washroom',
  shop_front: 'Shop front',
  interior: 'Interior',
  plot: 'Plot',
  road: 'Road',
  master_plan: 'Master plan',
  location_map: 'Location map',
  other: 'Other',
};

const HOME: readonly ListingPhotoTag[] = [
  'exterior',
  'building',
  'entrance',
  'living_room',
  'dining_room',
  'bedroom',
  'bathroom',
  'kitchen',
  'balcony',
  'view',
  'parking',
  'amenities',
  'other',
];
const LAND: readonly ListingPhotoTag[] = ['plot', 'road', 'view', 'master_plan', 'location_map', 'other'];

const KIND_TAGS: Record<PropertyKind, readonly ListingPhotoTag[]> = {
  home: HOME,
  house: HOME.filter((tag) => tag !== 'building'),
  farmhouse: ['exterior', 'entrance', 'living_room', 'bedroom', 'bathroom', 'kitchen', 'view', 'parking', 'amenities', 'plot', 'other'],
  pg: [
    'exterior',
    'entrance',
    'single_room',
    'double_sharing_room',
    'triple_sharing_room',
    'common_area',
    'kitchen',
    'bathroom',
    'amenities',
    'other',
  ],
  office: [
    'exterior',
    'building',
    'entrance',
    'reception',
    'workstations',
    'cabin',
    'meeting_room',
    'pantry',
    'washroom',
    'parking',
    'view',
    'other',
  ],
  shop: ['shop_front', 'interior', 'exterior', 'washroom', 'parking', 'road', 'other'],
  warehouse: ['exterior', 'interior', 'entrance', 'road', 'parking', 'other'],
  hospitality: [
    'exterior',
    'entrance',
    'reception',
    'bedroom',
    'bathroom',
    'dining_room',
    'kitchen',
    'common_area',
    'amenities',
    'view',
    'parking',
    'other',
  ],
  plot: LAND,
  agricultural: LAND,
};

/** The tags offered for a kind of property, in the order the select lists them; every tag when the kind is not known. */
export function photoTagsFor(kind: PropertyKind | null): readonly ListingPhotoTag[] {
  return kind === null ? (Object.keys(PHOTO_TAG_LABELS) as ListingPhotoTag[]) : KIND_TAGS[kind];
}

/** Kinds that show floor plans; a PG and land are described with tags instead. */
export function takesFloorPlans(kind: PropertyKind | null): boolean {
  return kind !== 'pg' && kind !== 'plot' && kind !== 'agricultural';
}
