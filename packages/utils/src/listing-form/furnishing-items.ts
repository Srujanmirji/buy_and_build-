import type { FurnishingItems } from '@buybuild/contracts/types';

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
