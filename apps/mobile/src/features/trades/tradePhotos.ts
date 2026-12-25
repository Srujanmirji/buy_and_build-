import type { IconName } from '@/features/ui/Icon';
import type { Crop } from '@/features/ui/CroppedPicture';
import type { PhotoSource } from '@/features/ui/Photo';
import { PICTURES, type PictureName } from '@/features/ui/pictures';
import { findGroup, groupsWith } from './catalogue';
import { findTrade } from './tradeList';

/**
 * The bundled pictures of each trade. They show the trade, never the business
 * beside them: none is a photo of the business, so nothing may call one of
 * these its photo or its work. Its own photos of past work are `PastWorkPage`.
 */
const CUTS: Readonly<Record<string, PictureName>> = {
  electricians: 'electricianCut',
  contractors: 'contractorCut',
  architects: 'engineerCut',
};

/** More pictures of the same kind of work, so neighbours in a list of one trade differ. */
const MORE: Readonly<Record<string, readonly PhotoSource[]>> = {
  electricians: [PICTURES.cctv_networking],
  contractors: [PICTURES.concrete, PICTURES.steelWork],
};

/** Where page 2 cuts each picture, so the person or the work stays in frame. The rest are cut in the middle. */
const CROPS: readonly [PictureName, Crop][] = [
  ['electricians', { x: 0.78, y: 0.3 }],
  ['architects', { x: 0.33, y: 0.5 }],
  ['contractors', { x: 0.3, y: 0.5 }],
  ['plumbers', { x: 0.7, y: 0.5 }],
  ['masonry', { x: 0.72, y: 0.5 }],
  ['carpenters', { x: 0.42, y: 0.5 }],
  ['hvac', { x: 0.58, y: 0.5 }],
  ['painting', { x: 0.56, y: 0.5 }],
  ['flooring', { x: 0.55, y: 0.5 }],
  ['fabrication', { x: 0.36, y: 0.5 }],
  ['interiors', { x: 0.3, y: 0.5 }],
];

/** Close-ups for the square-ish cards in Interests, where only two trades have one. */
const PORTRAITS: Readonly<Record<string, number>> = {
  electricians: require('../../../assets/trades/electrician-row.jpg'),
  contractors: require('../../../assets/trades/contractor-row-portrait.jpg'),
};

/** Waist up, with the tools of the trade, for the two-across cards in Interests. */
const WEEK: Readonly<Record<string, number>> = {
  electricians: require('../../../assets/trades/electrician-week.jpg'),
  contractors: require('../../../assets/trades/contractor-week.jpg'),
};

/** The cut-out person page 2 draws for three trades; null for the rest. */
export const tradeCut = (trade: string): PictureName | null =>
  CUTS[findTrade(trade)?.code ?? ''] ?? null;

/** Null for a trade with no picture: the card draws its icon. */
export function tradePicture(trade: string): PhotoSource {
  const name = findTrade(trade)?.pictureName;
  return name ? PICTURES[name] : null;
}

/** Your own business's cards cut the electrician further left, so the whole man shows. */
const OWN_ELECTRICIAN: Crop = { x: 0.4, y: 0.5 };

/** How to cut a picture this file gave out. `own` is for the cards of your own business. */
export const tradeCrop = (photo: PhotoSource, place?: 'own'): Crop | undefined =>
  place === 'own' && photo === PICTURES.electricians
    ? OWN_ELECTRICIAN
    : CROPS.find(([name]) => photo !== null && PICTURES[name] === photo)?.[1];

/** A trade outside the twelve takes its group's icon. */
export const tradeIcon = (trade: string): IconName =>
  findTrade(trade)?.icon ?? (findGroup(trade) ?? groupsWith(trade)[0])?.icon ?? 'wrench';

/** `index` is the row's place in its list. */
export function tradeRowPhoto(trade: string, index: number): PhotoSource {
  const rows = [tradePicture(trade), ...(MORE[findTrade(trade)?.code ?? ''] ?? [])];
  return rows[index % rows.length] ?? null;
}

export const tradePortrait = (trade: string): PhotoSource =>
  PORTRAITS[findTrade(trade)?.code ?? ''] ?? tradePicture(trade);

export const tradeWeekPhoto = (trade: string): PhotoSource =>
  WEEK[findTrade(trade)?.code ?? ''] ?? tradePortrait(trade);
