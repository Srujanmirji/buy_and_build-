import type { PublicListing } from '@buybuild/contracts/types';
import { formatArea } from '@buybuild/utils/formatters';
import { AREA_UNITS, bighaDefault, sqftPerUnit } from '@buybuild/utils/listing-form/land-units';

/**
 * An area as the poster entered it: "2.5 acre (1,08,900 sq.ft)". The API keeps
 * square feet only, so the entered unit travels beside it. A bigha is the
 * state's usual one, as when the post form is reopened; where a state has none,
 * or the unit is square feet, the figure is plain square feet. Compact leaves
 * the square feet out, for a card.
 */
export function areaText(sqft: number, listing: Pick<PublicListing, 'areaUnit' | 'state'>, isCompact = false): string {
  const unit = listing.areaUnit;
  if (!unit || unit === 'sqft') return formatArea(sqft);
  const factor = sqftPerUnit(unit, unit === 'bigha' ? bighaDefault(listing.state) : undefined);
  const label = AREA_UNITS.find((option) => option.value === unit)?.label;
  if (!factor || !label) return formatArea(sqft);
  const count = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(sqft / factor);
  return isCompact ? `${count} ${label}` : `${count} ${label} (${formatArea(sqft)})`;
}
