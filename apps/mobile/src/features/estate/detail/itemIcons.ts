import type { IconName } from '@/features/ui/Icon';

/** First match wins, so the narrower words stand first: a car park is not a park. */
const ICONS: readonly [RegExp, IconName][] = [
  [/washing machine|laundry/i, 'washingMachine'],
  [/kitchen|gas/i, 'kitchen'],
  [/chimney/i, 'chimney'],
  [/microwave/i, 'microwave'],
  [/exhaust/i, 'exhaustFan'],
  [/\bfan\b/i, 'fan'],
  [/\blight\b/i, 'bulb'],
  [/\b(ac|air conditioning)\b/i, 'airConditioner'],
  [/\bbed\b/i, 'bed'],
  [/wardrobe/i, 'wardrobe'],
  [/dth|cable/i, 'cableTv'],
  [/\btv\b/i, 'tv'],
  [/fridge/i, 'fridge'],
  [/geyser|hot water/i, 'geyser'],
  [/sofa/i, 'sofa'],
  [/dining/i, 'diningTable'],
  [/curtain/i, 'curtains'],
  [/solar/i, 'solar'],
  [/power|electric|ups|generator/i, 'bolt'],
  [/parking|truck/i, 'car'],
  [/cctv|camera/i, 'cctv'],
  [/security|gated|guard/i, 'shield'],
  [/borewell|\bwell\b/i, 'borewell'],
  [/water|swimming|pool|rain|sewage/i, 'water'],
  [/terrace/i, 'terrace'],
  [/garden|park\b|trees|crops/i, 'leaf'],
  [/\blift\b/i, 'lift'],
  [/wi-fi|internet/i, 'wifi'],
  [/housekeeping|cleaning/i, 'broom'],
  [/washroom/i, 'bath'],
  [/meal|breakfast|lunch|dinner|food|cafeteria|restaurant|pantry/i, 'meals'],
  [/hall|club|play|conference/i, 'people'],
  [/near |road|metro/i, 'pin'],
  [/noc|approved/i, 'document'],
];

/** The picture beside a thing a home has. One with no picture of its own gets a tick. */
export function itemIcon(label: string): IconName {
  return ICONS.find(([words]) => words.test(label))?.[1] ?? 'check';
}
