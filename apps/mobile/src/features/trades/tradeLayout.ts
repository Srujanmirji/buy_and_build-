import { tradeLabel as catalogueLabel, tradeTerms } from '@buybuild/contracts/trade-labels';
import { interestService, tradeLabel, tradePlural } from './providerDisplay.ts';
import { TRADES, findTrade } from './tradeList.ts';

/** Where page 2 puts the trades. Pure, so "each trade once" is tested. */

/** The two links on the card under Services Home's pictures. */
export const HOME_LINKS = ['electricians', 'architects'] as const;

/** "Find by trade": two columns of photo tiles, heights as drawn on a 180 wide column. */
export const HOME_TILES = [
  [
    { trade: 'plumbers', height: 188 },
    { trade: 'carpenters', height: 148 },
  ],
  [
    { trade: 'masonry', height: 148 },
    { trade: 'hvac', height: 188 },
  ],
] as const;

/** The six small tiles under them, three to a row. */
export const HOME_SMALL = [
  'painting',
  'flooring',
  'fabrication',
  'all_packers_and_movers',
  'contractors',
  'interiors',
] as const;

const SEARCH_FIRST = ['contractors', 'electricians', 'plumbers', 'architects'];

/** Search's row of chips: the drawn four, then the rest to swipe to. */
export const SEARCH_CHIPS: readonly string[] = [
  ...SEARCH_FIRST,
  ...TRADES.map((trade) => trade.code).filter((code) => !SEARCH_FIRST.includes(code)),
];

/** Search's chips with `chosen`: a trade outside the twelve gets its own, first, so it can be seen and cleared. */
export function searchChips(chosen: string | null): readonly string[] {
  return chosen === null || SEARCH_CHIPS.includes(chosen) ? SEARCH_CHIPS : [chosen, ...SEARCH_CHIPS];
}

const PAGE_CHIPS = ['all', 'architects', 'plumbers', 'electricians', 'contractors'];

/** A trade page's chips; `current` is added when it is not one of the drawn ones. */
export function tradeChips(current: string): string[] {
  const code = findTrade(current)?.code ?? current;
  return PAGE_CHIPS.includes(code) ? PAGE_CHIPS : [...PAGE_CHIPS, code];
}

/** Three trades to try when `current` has no business yet. */
export function otherTrades(current: string): string[] {
  const code = findTrade(current)?.code;
  return ['contractors', 'plumbers', 'electricians', 'architects']
    .filter((trade) => trade !== code)
    .slice(0, 3);
}

/** The service kept on an interest, as it is read: the app and the website send "Hvac" for AC repair. */
export function shownService(service: string, category: string): string {
  if (service === interestService(category)) return tradePlural(category);
  // One of the other services, sent by its name in the catalogue.
  const other = tradeTerms.find((term) => catalogueLabel(term) === service);
  return other ? tradeLabel(other) : service;
}
