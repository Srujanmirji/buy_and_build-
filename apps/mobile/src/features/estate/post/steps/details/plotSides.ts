import { digits } from '@buybuild/utils/listing-form/post-inputs';
import { plotSidesSqft } from '@buybuild/utils/listing-form/post-branches';
import type { OwnerListingDraft } from '@buybuild/utils/listing-form/post-property';
import { plainNumber } from '../../rowValues.ts';

const SQFT_IN_SQYD = 9;

/** An area to two decimals, with no noughts at the end. */
const rounded = (value: number): string => String(Math.round(value * 100) / 100);

/** The plot's area from its two sides, in the unit it is typed in; only feet and yards are worked out. */
function areaFromSides(draft: OwnerListingDraft): string {
  const sqft = plotSidesSqft(draft);
  if (sqft === undefined) return '';
  if (draft.areaUnit === 'sqft') return String(sqft);
  return draft.areaUnit === 'sqyd' ? rounded(sqft / SQFT_IN_SQYD) : '';
}

/** A side as typed, and the area that comes from it unless the poster typed an area of their own. */
export function sidePatch(draft: OwnerListingDraft, key: 'plotLength' | 'plotBreadth', text: string): Partial<OwnerListingDraft> {
  const patch = { [key]: digits(text, 6) };
  const before = areaFromSides(draft);
  const after = areaFromSides({ ...draft, ...patch });
  const isOurs = draft.area.trim() === '' || (before !== '' && plainNumber(draft.area.trim()) === before);
  return after !== '' && isOurs ? { ...patch, area: after } : patch;
}

/** "40 by 60 feet, about 267 sq yd", once both sides are known. */
export function sidesLine(draft: OwnerListingDraft): string {
  const sqft = plotSidesSqft(draft);
  if (sqft === undefined) return '';
  const other = draft.areaUnit === 'sqyd' ? `${sqft.toLocaleString('en-IN')} sq ft` : `about ${Math.round(sqft / SQFT_IN_SQYD).toLocaleString('en-IN')} sq yd`;
  return `${draft.plotBreadth} by ${draft.plotLength} feet, ${other}`;
}
