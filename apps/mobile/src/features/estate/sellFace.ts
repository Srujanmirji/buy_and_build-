import type { AgentApplicationStatus } from '@buybuild/contracts/types';

/** Which of page 2's ways the Sell tab is drawn for somebody signed in. */

export type SellFace = 'loading' | 'applying' | 'nothing' | 'hub';

/** Not sent and refused applications wait on nobody, so they do not take over the tab. */
const NOT_IN_PROGRESS: ReadonlySet<AgentApplicationStatus['status']> = new Set([
  'draft',
  'rejected',
  'approved',
]);

export function sellFace(seller: {
  isLoading: boolean;
  application: AgentApplicationStatus['status'] | null | undefined;
  /** How many the request returned; undefined if it failed. */
  listings: number | undefined;
  leads: number | undefined;
}): SellFace {
  if (seller.isLoading) return 'loading';
  if (seller.application && !NOT_IN_PROGRESS.has(seller.application)) return 'applying';
  return seller.listings === 0 && seller.leads === 0 ? 'nothing' : 'hub';
}

/** "verification" is wider than the box beside the picture at the drawn size. */
const LONG_WORD = 10;
/** Past this text size even a short word outgrows the box. */
const BESIDE_PICTURE_SCALE = 1.1;

export function applyingTitleLook(title: string, fontScale: number) {
  const isLongWord = title.split(' ').some((word) => word.length >= LONG_WORD);
  const beside = isLongWord ? ('74%' as const) : ('64%' as const);
  return { isLongWord, width: fontScale > BESIDE_PICTURE_SCALE ? ('100%' as const) : beside };
}
