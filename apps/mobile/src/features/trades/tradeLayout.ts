import { tradeLabel as catalogueLabel, tradeTerms } from '@buybuild/contracts/trade-labels';
import { findKinds } from './catalogue.ts';
import { interestService, tradeLabel, tradePlural } from './providerDisplay.ts';
import { TRADES, findTrade } from './tradeList.ts';

/** Where the screens put the trades. Pure, so "each trade once" is tested. */

/** "Find by trade" on Services' Home: all twelve, four to a row. */
export const HOME_TRADES: readonly string[] = [
  'plumbers',
  'electricians',
  'masonry',
  'carpenters',
  'painting',
  'hvac',
  'flooring',
  'architects',
  'contractors',
  'fabrication',
  'interiors',
  'all_packers_and_movers',
];

/** The first row of those, for somebody who has asked nobody yet. */
export const FIRST_TRADES = HOME_TRADES.slice(0, 4);

const SEARCH_FIRST = ['contractors', 'electricians', 'plumbers', 'architects'];

/** Search's row of chips: the drawn four, then the rest to swipe to. */
export const SEARCH_CHIPS: readonly string[] = [
  ...SEARCH_FIRST,
  ...TRADES.map((trade) => trade.code).filter((code) => !SEARCH_FIRST.includes(code)),
];

/** Search's chips, `chosen` first so it is seen without swiping; it is added when it is not one of the twelve. */
export function searchChips(chosen: string | null): readonly string[] {
  return chosen === null
    ? SEARCH_CHIPS
    : [chosen, ...SEARCH_CHIPS.filter((chip) => chip !== chosen)];
}

/** Kinds of work offered under the search box. */
const SUGGESTED = 3;

/** The kinds the typed words name, to pick in one tap, also while another trade is chosen. */
export function suggestedKinds(words: string, chosen: string | null) {
  return findKinds(words)
    .filter((kind) => kind.slug !== chosen)
    .slice(0, SUGGESTED);
}

const PAGE_CHIPS = ['all', 'architects', 'plumbers', 'electricians', 'contractors'];

/** A trade page's chips, `current` first so it is seen without swiping; it is added when it is not one of the drawn ones. */
export function tradeChips(current: string): string[] {
  const code = findTrade(current)?.code ?? current;
  return [code, ...PAGE_CHIPS.filter((chip) => chip !== code)];
}

/** Other trades to try beside `current`: four when it has no business yet, fewer under a list. */
export function otherTrades(current: string, count = 4): string[] {
  const code = findTrade(current)?.code;
  return ['contractors', 'plumbers', 'electricians', 'architects', 'carpenters']
    .filter((trade) => trade !== code)
    .slice(0, count);
}

/** The service kept on an interest, as it is read: the app and the website send "Hvac" for AC repair. */
export function shownService(service: string, category: string): string {
  if (service === interestService(category)) return tradePlural(category);
  // One of the other services, sent by its name in the catalogue.
  const other = tradeTerms.find((term) => catalogueLabel(term) === service);
  return other ? tradeLabel(other) : service;
}
