import { canonicalServiceType } from '@buybuild/contracts/service-taxonomy';
// Type-only, so both are erased: the pictures and icons cannot load in a test.
import type { IconName } from '@/features/ui/Icon';
import type { PictureName } from '@/features/ui/pictures';

export interface TradeChoice {
  /** The server's category slug: what a new business is listed under, as the website does it. */
  code: string;
  /** As page 2's tiles say it: "Masons". */
  label: string;
  /** One of them, for a card or a form chip: "Mason". */
  one: string;
  pictureName: PictureName | null;
  icon: IconName;
}

/**
 * The twelve trades page 2 draws on Services, the listing form's four first.
 * The server has many more; one it sends that is not here reads as words.
 */
export const TRADES: readonly TradeChoice[] = [
  { code: 'architects', label: 'Architects', one: 'Architect', pictureName: 'architects', icon: 'document' },
  { code: 'plumbers', label: 'Plumbers', one: 'Plumber', pictureName: 'plumbers', icon: 'water' },
  { code: 'electricians', label: 'Electricians', one: 'Electrician', pictureName: 'electricians', icon: 'bolt' },
  { code: 'contractors', label: 'Contractors', one: 'Contractor', pictureName: 'contractors', icon: 'building' },
  { code: 'carpenters', label: 'Carpenters', one: 'Carpenter', pictureName: 'carpenters', icon: 'wrench' },
  { code: 'masonry', label: 'Masons', one: 'Mason', pictureName: 'masonry', icon: 'blocks' },
  // The website registers and filters "AC Technician" as hvac.
  { code: 'hvac', label: 'AC repair', one: 'AC technician', pictureName: 'hvac', icon: 'airConditioner' },
  { code: 'painting', label: 'Painters', one: 'Painter', pictureName: 'painting', icon: 'pencil' },
  { code: 'flooring', label: 'Tile layers', one: 'Tile layer', pictureName: 'flooring', icon: 'grid' },
  { code: 'fabrication', label: 'Welders', one: 'Welder', pictureName: 'fabrication', icon: 'wrench' },
  // The server also has an unjoined 'moving' category; the website uses this one.
  { code: 'all_packers_and_movers', label: 'Movers', one: 'Mover', pictureName: 'packers_and_movers', icon: 'box' },
  { code: 'interiors', label: 'Interior designers', one: 'Interior designer', pictureName: 'interiors', icon: 'sofa' },
];

/** By any slug the server knows the trade as: 'civil_contractors' is Contractors too. */
export function findTrade(slug: string): TradeChoice | undefined {
  const canonical = canonicalServiceType(slug);
  return TRADES.find((trade) => trade.code === canonical);
}
