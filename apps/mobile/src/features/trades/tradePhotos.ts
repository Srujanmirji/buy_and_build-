import type { IconName } from '@/features/ui/Icon';
import type { PhotoSource } from '@/features/ui/Photo';
import { PICTURES, type PictureName } from '@/features/ui/pictures';
import { findTrade } from './tradeList';

/**
 * The bundled pictures of each trade. They show the trade, never the business
 * beside them: the API has no photo of a business, so nothing may call one of
 * these its photo or its work.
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

export const tradeIcon = (trade: string): IconName => findTrade(trade)?.icon ?? 'wrench';

/** `index` is the row's place in its list. */
export function tradeRowPhoto(trade: string, index: number): PhotoSource {
  const rows = [tradePicture(trade), ...(MORE[findTrade(trade)?.code ?? ''] ?? [])];
  return rows[index % rows.length] ?? null;
}

export const tradePortrait = (trade: string): PhotoSource =>
  PORTRAITS[findTrade(trade)?.code ?? ''] ?? tradePicture(trade);

export const tradeWeekPhoto = (trade: string): PhotoSource =>
  WEEK[findTrade(trade)?.code ?? ''] ?? tradePortrait(trade);
